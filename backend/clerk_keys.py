"""Bounded cache of the public keys that sign Clerk session tokens.

The Clerk SDK asks Clerk for its keys whenever a token names an unknown key or
has a bad signature, so anonymous requests could trigger unlimited outbound
calls. This cache decides when to refresh by time only, never per request.
"""

from __future__ import annotations

import logging
import threading
import time
from typing import Callable

import httpx
import jwt
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

logger = logging.getLogger(__name__)

CLERK_JWKS_URL = "https://api.clerk.com/v1/jwks"
FETCH_TIMEOUT_SECONDS = 5
# Drop keys that Clerk has retired after at most this long (the SDK's own value).
MAX_KEY_AGE_SECONDS = 300
# An unknown key ID may mean Clerk rotated its keys, but look at most this often.
MIN_REFRESH_SECONDS = 60
# Nobody can sign in without any key, so recover from a failed first load sooner.
EMPTY_RETRY_SECONDS = 5

FetchKeys = Callable[[str], dict[str, str]]


def fetch_clerk_signing_keys(secret_key: str) -> dict[str, str]:
    """Return Clerk's current RSA public keys as PEM text, by key ID."""
    response = httpx.get(
        CLERK_JWKS_URL,
        headers={"Authorization": f"Bearer {secret_key}"},
        timeout=FETCH_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    keys = {
        item["kid"]: jwt.PyJWK(item, algorithm="RS256")
        .key.public_bytes(Encoding.PEM, PublicFormat.SubjectPublicKeyInfo)
        .decode("ascii")
        for item in response.json()["keys"]
        if item.get("kty") == "RSA" and item.get("kid")
    }
    if not keys:
        raise ValueError("Clerk returned no RSA signing keys")
    return keys


class ClerkSigningKeys:
    """Thread-safe key lookup with a hard ceiling on calls to Clerk."""

    def __init__(
        self,
        fetch: FetchKeys = fetch_clerk_signing_keys,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._fetch = fetch
        self._clock = clock
        self._lock = threading.Lock()
        self._keys: dict[str, str] = {}
        self._loaded_at = 0.0
        self._next_refresh_at: float | None = None

    def get(self, key_id: str, secret_key: str) -> str | None:
        fresh = self._clock() - self._loaded_at < MAX_KEY_AGE_SECONDS
        if not (fresh and key_id in self._keys):
            self._refresh_if_allowed(secret_key)
        # After a failed refresh, known keys keep working through a Clerk outage.
        return self._keys.get(key_id)

    def _refresh_if_allowed(self, secret_key: str) -> None:
        # Wait for another thread's fetch only when there is no key to use yet.
        if not self._lock.acquire(blocking=not self._keys):
            return
        try:
            now = self._clock()
            if self._next_refresh_at is not None and now < self._next_refresh_at:
                return
            try:
                self._keys = self._fetch(secret_key)
                self._loaded_at = now
            except Exception as exc:
                logger.warning(
                    "clerk_signing_keys_fetch_failed error=%s", type(exc).__name__
                )
            self._next_refresh_at = now + (
                MIN_REFRESH_SECONDS if self._keys else EMPTY_RETRY_SECONDS
            )
        finally:
            self._lock.release()
