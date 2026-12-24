"""Session-token checks with the real Clerk SDK and locally generated keys."""

from __future__ import annotations

import json
import logging
import threading
import time
from typing import Any

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from fastapi import Request

from backend.auth import ClerkAuthenticationError, ClerkSDKRequestAuthenticator
from backend.clerk_keys import (
    EMPTY_RETRY_SECONDS,
    MAX_KEY_AGE_SECONDS,
    MIN_REFRESH_SECONDS,
    ClerkSigningKeys,
    fetch_clerk_signing_keys,
)
from backend.config import Settings

ORIGIN = "https://planner.example"
SECRET = "sk_test_not_a_real_secret"
SETTINGS = Settings(
    _env_file=None, CLERK_SECRET_KEY=SECRET, CLERK_AUTHORIZED_PARTIES=[ORIGIN]
)
CURRENT, ROTATED, ATTACKER = (
    rsa.generate_private_key(public_exponent=65537, key_size=2048) for _ in range(3)
)


def _pem(key: rsa.RSAPrivateKey) -> str:
    return (
        key.public_key()
        .public_bytes(Encoding.PEM, PublicFormat.SubjectPublicKeyInfo)
        .decode()
    )


def _token(key: rsa.RSAPrivateKey, kid: str | None, **claims: Any) -> str:
    now = int(time.time())
    payload = {
        "sub": "user_1",
        "azp": ORIGIN,
        "iat": now - 5,
        "nbf": now - 5,
        "exp": now + 60,
    }
    return jwt.encode(
        payload | claims,
        key,
        algorithm="RS256",
        headers={"kid": kid} if kid is not None else None,
    )


class FakeClerk:
    """Serve signing keys, count the calls, and move time by hand."""

    def __init__(self) -> None:
        self.keys = {"current": _pem(CURRENT)}
        self.calls = 0
        self.down = False
        self.now = 1000.0
        self.authenticator = ClerkSDKRequestAuthenticator(
            signing_keys=ClerkSigningKeys(fetch=self.fetch, clock=lambda: self.now)
        )

    def fetch(self, secret_key: str) -> dict[str, str]:
        assert secret_key == SECRET
        self.calls += 1
        if self.down:
            raise httpx.ConnectError("private transport detail")
        return dict(self.keys)

    def subject(self, token: str) -> str:
        request = Request(
            {
                "type": "http",
                "headers": [(b"authorization", f"Bearer {token}".encode())],
            }
        )
        return self.authenticator.authenticate(request, SETTINGS).subject

    def rejects(self, token: str) -> bool:
        with pytest.raises(ClerkAuthenticationError):
            self.subject(token)
        return True


@pytest.fixture
def clerk(monkeypatch: pytest.MonkeyPatch) -> FakeClerk:
    def no_network(*_args: Any, **_kwargs: Any) -> None:
        pytest.fail("Token checks must not open a connection")

    monkeypatch.setattr(httpx.Client, "send", no_network)
    return FakeClerk()


def test_valid_tokens_share_one_key_fetch(clerk: FakeClerk) -> None:
    for number in range(20):
        token = _token(CURRENT, "current", sub=f"user_{number}")
        assert clerk.subject(token) == f"user_{number}"
    assert clerk.calls == 1


def test_fake_tokens_cannot_cause_repeated_calls_or_block_real_users(
    clerk: FakeClerk,
) -> None:
    assert clerk.subject(_token(CURRENT, "current")) == "user_1"
    clerk.now += MIN_REFRESH_SECONDS
    for number in range(100):
        assert clerk.rejects(_token(ATTACKER, f"unknown-{number}"))
        assert clerk.rejects(_token(ATTACKER, "current"))
    assert clerk.calls == 2
    assert clerk.subject(_token(CURRENT, "current")) == "user_1"
    assert clerk.calls == 2


@pytest.mark.parametrize(
    "claims",
    [
        {"exp": int(time.time()) - 3600},
        {"nbf": int(time.time()) + 3600},
        {"azp": "https://attacker.example"},
        {"azp": None},
        {"sub": " "},
    ],
)
def test_genuine_signature_does_not_excuse_bad_claims(
    clerk: FakeClerk, claims: dict[str, Any]
) -> None:
    assert clerk.rejects(_token(CURRENT, "current", **claims))


def test_unsigned_hmac_and_malformed_tokens_are_rejected(clerk: FakeClerk) -> None:
    claims = {"sub": "user_1", "azp": ORIGIN, "exp": int(time.time()) + 60}
    headers = {"kid": "current"}
    assert clerk.rejects(jwt.encode(claims, None, algorithm="none", headers=headers))
    assert clerk.rejects(jwt.encode(claims, "x" * 32, "HS256", headers=headers))
    calls = clerk.calls
    for token in ("", "not-a-token", "a.b.c", _token(CURRENT, None)):
        assert clerk.rejects(token)
    assert clerk.calls == calls


def test_new_clerk_key_is_picked_up_and_retired_key_is_dropped(
    clerk: FakeClerk,
) -> None:
    assert clerk.subject(_token(CURRENT, "current")) == "user_1"
    clerk.keys = {"rotated": _pem(ROTATED)}
    assert clerk.rejects(_token(ROTATED, "rotated"))
    clerk.now += MIN_REFRESH_SECONDS
    assert clerk.subject(_token(ROTATED, "rotated")) == "user_1"
    assert clerk.rejects(_token(CURRENT, "current"))
    assert clerk.calls == 2


def test_retired_key_is_dropped_without_any_unknown_token(clerk: FakeClerk) -> None:
    assert clerk.subject(_token(CURRENT, "current")) == "user_1"
    clerk.keys = {"rotated": _pem(ROTATED)}
    clerk.now += MAX_KEY_AGE_SECONDS
    assert clerk.rejects(_token(CURRENT, "current"))


def test_loaded_keys_survive_a_clerk_outage(
    clerk: FakeClerk, caplog: pytest.LogCaptureFixture
) -> None:
    assert clerk.subject(_token(CURRENT, "current")) == "user_1"
    clerk.down = True
    clerk.now += MAX_KEY_AGE_SECONDS
    with caplog.at_level(logging.WARNING, logger="backend.clerk_keys"):
        for _ in range(10):
            assert clerk.subject(_token(CURRENT, "current")) == "user_1"
    assert clerk.calls == 2
    assert "clerk_signing_keys_fetch_failed error=ConnectError" in caplog.text
    assert "private transport detail" not in caplog.text
    assert SECRET not in caplog.text


def test_failed_first_load_is_retried_soon(clerk: FakeClerk) -> None:
    clerk.down = True
    for _ in range(10):
        assert clerk.rejects(_token(CURRENT, "current"))
    assert clerk.calls == 1
    clerk.down = False
    clerk.now += EMPTY_RETRY_SECONDS
    assert clerk.subject(_token(CURRENT, "current")) == "user_1"


def test_slow_refresh_does_not_hold_up_requests_with_a_known_key() -> None:
    now = [1000.0]
    started, release = threading.Event(), threading.Event()
    calls: list[str] = []

    def fetch(secret_key: str) -> dict[str, str]:
        calls.append(secret_key)
        if len(calls) > 1:
            started.set()
            assert release.wait(10)
        return {"current": "pem"}

    keys = ClerkSigningKeys(fetch=fetch, clock=lambda: now[0])
    assert keys.get("current", SECRET) == "pem"
    now[0] += MAX_KEY_AGE_SECONDS
    refresh = threading.Thread(target=keys.get, args=("unknown", SECRET))
    refresh.start()
    try:
        assert started.wait(10)
        # Returns while the other thread is still waiting for Clerk.
        assert keys.get("current", SECRET) == "pem"
    finally:
        release.set()
        refresh.join(10)
    assert len(calls) == 2


def test_simultaneous_first_requests_share_one_fetch() -> None:
    calls: list[str] = []

    def fetch(secret_key: str) -> dict[str, str]:
        calls.append(secret_key)
        time.sleep(0.05)
        return {"current": "pem"}

    keys = ClerkSigningKeys(fetch=fetch)
    results: list[str | None] = []
    threads = [
        threading.Thread(target=lambda: results.append(keys.get("current", SECRET)))
        for _ in range(8)
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(10)
    assert results == ["pem"] * 8
    assert len(calls) == 1


def _serve(monkeypatch: pytest.MonkeyPatch, status: int, body: Any) -> list[Any]:
    calls: list[Any] = []

    def get(url: str, **kwargs: Any) -> httpx.Response:
        calls.append((url, kwargs))
        return httpx.Response(status, json=body, request=httpx.Request("GET", url))

    monkeypatch.setattr("backend.clerk_keys.httpx.get", get)
    return calls


def test_fetch_reads_rsa_keys_from_clerk(monkeypatch: pytest.MonkeyPatch) -> None:
    rsa_key = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(CURRENT.public_key()))
    other = json.loads(
        jwt.algorithms.ECAlgorithm.to_jwk(
            ec.generate_private_key(ec.SECP256R1()).public_key()
        )
    )
    calls = _serve(
        monkeypatch,
        200,
        {
            "keys": [
                rsa_key | {"kid": "current", "use": "sig", "alg": "RS256"},
                other | {"kid": "elliptic"},
                rsa_key,
            ]
        },
    )
    assert fetch_clerk_signing_keys(SECRET) == {"current": _pem(CURRENT)}
    url, options = calls[0]
    assert url == "https://api.clerk.com/v1/jwks"
    assert options["headers"] == {"Authorization": f"Bearer {SECRET}"}
    assert options["timeout"] == 5


@pytest.mark.parametrize(
    ("status", "body"), [(500, {}), (401, {"errors": []}), (200, {"keys": []})]
)
def test_unusable_key_response_is_an_error(
    monkeypatch: pytest.MonkeyPatch, status: int, body: Any
) -> None:
    _serve(monkeypatch, status, body)
    with pytest.raises((httpx.HTTPStatusError, ValueError)):
        fetch_clerk_signing_keys(SECRET)
