from __future__ import annotations

import uuid
from collections.abc import Iterator
from pathlib import Path
from typing import Any
from unittest.mock import patch

import jwt
import pytest
import sqlalchemy as sa
from clerk_backend_api.security.types import (
    AuthenticateRequestOptions,
    AuthStatus,
    RequestState,
)
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from backend.auth import (
    CLERK_PROVIDER,
    ClerkAuthenticationError,
    ClerkSDKRequestAuthenticator,
    VerifiedClerkSession,
    resolve_or_provision_account,
)
from backend.clerk_keys import ClerkSigningKeys
from backend.clerk_profile import ClerkProfile
from backend.config import Settings
from backend.db import DatabaseRuntime
from backend.main import create_app
from backend.models import (
    Account,
    AccountIdentity,
    Base,
    Group,
    GroupMembership,
    MembershipRole,
    User,
)
from backend.terms import CURRENT_TERMS_VERSION


class MockRequestAuthenticator:
    def __init__(self) -> None:
        self.valid_sessions: dict[str, VerifiedClerkSession] = {}
        self.profiles: dict[str, ClerkProfile] = {}
        self.profile_calls: list[str] = []
        self.profile_failures: set[str] = set()
        self.rejected_tokens: dict[str, str] = {}
        self.unexpected_tokens: set[str] = set()

    def add_session(
        self,
        token: str,
        subject: str,
        email: str | None = None,
        username: str | None = None,
        display_name: str | None = None,
    ) -> None:
        self.valid_sessions[token] = VerifiedClerkSession(subject=subject)
        self.profiles[subject] = ClerkProfile(
            email=email,
            username=username,
            display_name=display_name,
        )

    def fetch_profile(self, clerk_user_id: str) -> ClerkProfile:
        self.profile_calls.append(clerk_user_id)
        if clerk_user_id in self.profile_failures:
            raise RuntimeError("simulated Clerk profile API failure")
        return self.profiles[clerk_user_id]

    def reject(self, token: str, category: str) -> None:
        self.rejected_tokens[token] = category

    def authenticate(
        self,
        request: Request,
        app_settings: Settings,
    ) -> VerifiedClerkSession:
        del app_settings
        token = request.headers["Authorization"].split()[1]
        if token in self.unexpected_tokens:
            raise RuntimeError("simulated SDK failure")
        if token in self.rejected_tokens:
            raise ClerkAuthenticationError(self.rejected_tokens[token])
        try:
            return self.valid_sessions[token]
        except KeyError as exc:
            raise ClerkAuthenticationError("request_rejected") from exc


@pytest.fixture
def mock_authenticator() -> MockRequestAuthenticator:
    return MockRequestAuthenticator()


@pytest.fixture
def auth_sqlite_runtime(tmp_path: Path) -> Iterator[DatabaseRuntime]:
    db_file = tmp_path / "auth_test.db"
    engine = create_engine(f"sqlite:///{db_file}")

    @sa.event.listens_for(engine, "connect")
    def _register_sqlite_functions(dbapi_connection, _):
        dbapi_connection.create_function(
            "btrim", 1, lambda s: s.strip() if s is not None else None
        )

    Base.metadata.create_all(engine)
    runtime = DatabaseRuntime(engine=engine, safe_url=f"sqlite:///{db_file}")
    yield runtime
    runtime.dispose()


@pytest.fixture
def auth_app(
    auth_sqlite_runtime: DatabaseRuntime,
    mock_authenticator: MockRequestAuthenticator,
) -> FastAPI:
    test_settings = Settings(
        _env_file=None,
        APP_ENV="test",
        LOG_LEVEL="CRITICAL",
        CORS_ALLOWED_ORIGINS=["http://testserver"],
    )
    application = create_app(test_settings, database_runtime=auth_sqlite_runtime)

    with patch("backend.main.validate_database_readiness"):
        application.state.request_authenticator = mock_authenticator
        application.state.clerk_profile_client = mock_authenticator
        yield application


@pytest.fixture
def client(auth_app: FastAPI) -> Iterator[TestClient]:
    with TestClient(auth_app) as test_client:
        yield test_client


def _authorization(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_unauthenticated_me_returns_401(client: TestClient) -> None:
    response = client.get("/api/me")
    assert response.status_code == 401
    assert response.json()["detail"] == "Missing Authorization header"


def test_invalid_auth_header_format_returns_401(client: TestClient) -> None:
    response = client.get("/api/me", headers={"Authorization": "InvalidToken"})
    assert response.status_code == 401
    assert "Expected 'Bearer <token>'" in response.json()["detail"]


@pytest.mark.parametrize(
    "token",
    [
        "bad-token",
        "eyJhbGciOiJub25lIn0.eyJzdWIiOiJmb3JnZWQifQ.",
        "forged.header.signature",
    ],
)
def test_malformed_unsigned_and_forged_tokens_return_401_without_provisioning(
    client: TestClient,
    mock_authenticator: MockRequestAuthenticator,
    auth_sqlite_runtime: DatabaseRuntime,
    token: str,
) -> None:
    response = client.get("/api/me", headers=_authorization(token))
    assert response.status_code == 401
    assert response.json()["detail"] == "Could not validate credentials"

    with auth_sqlite_runtime.open_session() as session:
        assert session.query(Account).count() == 0
        assert session.query(AccountIdentity).count() == 0
    assert mock_authenticator.profile_calls == []


def test_authentication_sdk_failure_returns_401(
    client: TestClient,
    mock_authenticator: MockRequestAuthenticator,
) -> None:
    token = "sdk-failure"
    mock_authenticator.unexpected_tokens.add(token)
    assert client.get("/api/me", headers=_authorization(token)).status_code == 401


@pytest.mark.parametrize(
    ("token", "category"),
    [
        ("wrong-authorized-party", "request_rejected_wrong_authorized_party"),
        ("oauth-token", "request_rejected_non_session_token"),
        ("expired-session", "request_rejected_expired_token"),
        ("invalid-signature", "request_rejected_invalid_signature"),
    ],
)
def test_clerk_rejected_authentication_states_return_401(
    client: TestClient,
    mock_authenticator: MockRequestAuthenticator,
    token: str,
    category: str,
) -> None:
    mock_authenticator.reject(token, category)
    assert client.get("/api/me", headers=_authorization(token)).status_code == 401


def _token_and_keys() -> tuple[str, ClerkSigningKeys]:
    """A token naming a known key; the SDK is faked, so nothing checks it."""
    token = jwt.encode({}, "x" * 32, algorithm="HS256", headers={"kid": "key_1"})
    return token, ClerkSigningKeys(fetch=lambda secret_key: {"key_1": "public-key"})


def test_official_clerk_authenticator_enforces_session_only_and_authorized_parties() -> (
    None
):
    token, signing_keys = _token_and_keys()
    captured: dict[str, Any] = {}

    def fake_authenticate_request(
        request: Request,
        options: AuthenticateRequestOptions,
    ) -> RequestState:
        captured["request"] = request
        captured["options"] = options
        return RequestState(
            status=AuthStatus.SIGNED_IN,
            token="verified-session-token",
            payload={"sub": "user_verified", "email": "verified@example.com"},
        )

    request = Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/api/me",
            "headers": [(b"authorization", f"Bearer {token}".encode())],
        }
    )
    app_settings = Settings(
        _env_file=None,
        CLERK_SECRET_KEY="sk_test_not_a_real_secret",
        CLERK_AUTHORIZED_PARTIES=["https://planner.example"],
    )

    verified = ClerkSDKRequestAuthenticator(
        fake_authenticate_request, signing_keys
    ).authenticate(request, app_settings)

    assert verified.subject == "user_verified"
    options = captured["options"]
    assert options.accepts_token == ["session_token"]
    assert options.authorized_parties == ["https://planner.example"]
    # Without the secret the SDK cannot call Clerk while it checks a token.
    assert options.jwt_key == "public-key"
    assert options.secret_key is None


@pytest.mark.parametrize(
    "state",
    [
        RequestState(status=AuthStatus.SIGNED_OUT),
        RequestState(status=AuthStatus.SIGNED_IN, token="token", payload=None),
    ],
)
def test_official_clerk_authenticator_rejects_invalid_sdk_state(
    state: RequestState,
) -> None:
    token, signing_keys = _token_and_keys()
    request = Request(
        {"type": "http", "headers": [(b"authorization", f"Bearer {token}".encode())]}
    )
    app_settings = Settings(
        _env_file=None,
        CLERK_SECRET_KEY="sk_test_not_a_real_secret",
        CLERK_AUTHORIZED_PARTIES=["https://planner.example"],
    )
    authenticator = ClerkSDKRequestAuthenticator(
        lambda request, options: state, signing_keys
    )
    with pytest.raises(ClerkAuthenticationError, match="authentication failed"):
        authenticator.authenticate(request, app_settings)


def test_official_clerk_authenticator_fails_closed_without_configuration() -> None:
    request = Request({"type": "http", "headers": []})
    authenticator = ClerkSDKRequestAuthenticator(
        lambda request, options: pytest.fail("SDK must not be called")
    )

    with pytest.raises(ClerkAuthenticationError):
        authenticator.authenticate(request, Settings(_env_file=None))
    with pytest.raises(ClerkAuthenticationError):
        authenticator.authenticate(
            request,
            Settings(
                _env_file=None,
                CLERK_SECRET_KEY="sk_test_not_a_real_secret",
                CLERK_AUTHORIZED_PARTIES=[],
            ),
        )


@pytest.mark.parametrize(
    ("configuration", "expected_error"),
    [
        (
            {"CLERK_AUTHORIZED_PARTIES": ["https://planner.example"]},
            "CLERK_SECRET_KEY is required in production",
        ),
        (
            {"CLERK_SECRET_KEY": "sk_test_not_a_real_secret"},
            "CLERK_AUTHORIZED_PARTIES is required in production",
        ),
    ],
)
def test_production_settings_require_complete_clerk_configuration(
    auth_sqlite_runtime: DatabaseRuntime,
    configuration: dict[str, Any],
    expected_error: str,
) -> None:
    app_settings = Settings(
        _env_file=None,
        APP_ENV="production",
        **configuration,
    )
    application = create_app(app_settings, database_runtime=auth_sqlite_runtime)

    with pytest.raises(ValueError, match=expected_error):
        with TestClient(application):
            pass


def test_verified_session_provisions_only_internal_account_and_identity(
    client: TestClient,
    mock_authenticator: MockRequestAuthenticator,
    auth_sqlite_runtime: DatabaseRuntime,
) -> None:
    token = "valid-token-user-1"
    subject = "user_clerk_12345"
    mock_authenticator.add_session(
        token=token,
        subject=subject,
        email="test@example.com",
        username="test-adventurer",
        display_name="Test Adventurer",
    )

    response = client.get("/api/me", headers=_authorization(token))
    assert response.status_code == 200
    account_id = uuid.UUID(response.json()["id"])
    assert str(account_id) != subject

    with auth_sqlite_runtime.open_session() as session:
        account = session.get(Account, account_id)
        assert account is not None
        assert account.email == "test@example.com"
        assert account.username == "test-adventurer"
        assert account.profile_synced_at is not None
        assert len(account.identities) == 1
        assert account.identities[0].provider == CLERK_PROVIDER
        assert account.identities[0].provider_subject == subject
        assert session.query(User).count() == 0


def test_repeated_verified_identity_returns_same_account_without_duplicates(
    client: TestClient,
    mock_authenticator: MockRequestAuthenticator,
    auth_sqlite_runtime: DatabaseRuntime,
) -> None:
    token = "valid-token-repeated"
    mock_authenticator.add_session(token, "user_clerk_repeated")

    first = client.get("/api/me", headers=_authorization(token))
    second = client.get("/api/me", headers=_authorization(token))
    assert first.status_code == second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    assert mock_authenticator.profile_calls == ["user_clerk_repeated"]

    with auth_sqlite_runtime.open_session() as session:
        assert session.query(Account).count() == 1
        assert session.query(AccountIdentity).count() == 1


def test_profile_api_failure_keeps_new_account_usable_and_retryable(
    client: TestClient,
    mock_authenticator: MockRequestAuthenticator,
    auth_sqlite_runtime: DatabaseRuntime,
) -> None:
    token = "valid-token-profile-failure"
    subject = "user_profile_failure"
    mock_authenticator.add_session(
        token,
        subject,
        email="later@example.com",
        username="later-name",
        display_name="Later Name",
    )
    mock_authenticator.profile_failures.add(subject)

    first = client.get("/api/me", headers=_authorization(token))
    assert first.status_code == 200
    account_id = uuid.UUID(first.json()["id"])
    assert first.json()["email"] is None
    assert first.json()["username"] is None
    assert first.json()["display_name"] is None

    with auth_sqlite_runtime.open_session() as session:
        assert session.query(Account).count() == 1
        assert session.query(AccountIdentity).count() == 1
        assert session.get(Account, account_id).profile_synced_at is None

    mock_authenticator.profile_failures.remove(subject)
    second = client.get("/api/me", headers=_authorization(token))
    assert second.status_code == 200
    assert second.json()["id"] == str(account_id)
    assert second.json()["email"] == "later@example.com"
    assert second.json()["username"] == "later-name"
    assert second.json()["display_name"] == "Later Name"


def test_existing_incomplete_account_is_enriched_on_next_verified_request(
    client: TestClient,
    mock_authenticator: MockRequestAuthenticator,
    auth_sqlite_runtime: DatabaseRuntime,
) -> None:
    subject = "user_existing_incomplete"
    with auth_sqlite_runtime.open_session() as session:
        existing = resolve_or_provision_account(session, CLERK_PROVIDER, subject)
        existing_id = existing.id

    mock_authenticator.add_session(
        "existing-incomplete-token",
        subject,
        email="existing@example.com",
        username="existing-player",
        display_name="Existing Player",
    )
    response = client.get(
        "/api/me",
        headers=_authorization("existing-incomplete-token"),
    )

    assert response.status_code == 200
    assert response.json()["id"] == str(existing_id)
    with auth_sqlite_runtime.open_session() as session:
        account = session.get(Account, existing_id)
        assert account.email == "existing@example.com"
        assert account.username == "existing-player"
        assert account.display_name == "Existing Player"
        assert session.query(Account).count() == 1
        assert session.query(AccountIdentity).count() == 1


def test_unlinked_authenticated_account_is_forbidden_without_creating_user(
    client: TestClient,
    mock_authenticator: MockRequestAuthenticator,
    auth_sqlite_runtime: DatabaseRuntime,
) -> None:
    token = "unlinked-account"
    mock_authenticator.add_session(token, "user_unlinked")
    assert (
        client.put(
            "/api/me/terms",
            headers=_authorization(token),
            json={"terms_version": CURRENT_TERMS_VERSION},
        ).status_code
        == 200
    )

    response = client.get("/api/me/groups", headers=_authorization(token))
    assert response.status_code == 403
    assert response.json()["detail"] == (
        "Authenticated account is not linked to a DnD user"
    )
    with auth_sqlite_runtime.open_session() as session:
        assert session.query(Account).count() == 1
        assert session.query(User).count() == 0


def test_linked_authenticated_account_resolves_existing_dnd_user(
    client: TestClient,
    mock_authenticator: MockRequestAuthenticator,
    auth_sqlite_runtime: DatabaseRuntime,
) -> None:
    token = "linked-account"
    mock_authenticator.add_session(token, "user_linked")
    assert (
        client.put(
            "/api/me/terms",
            headers=_authorization(token),
            json={"terms_version": CURRENT_TERMS_VERSION},
        ).status_code
        == 200
    )
    account_response = client.get("/api/me", headers=_authorization(token))
    account_id = uuid.UUID(account_response.json()["id"])

    with auth_sqlite_runtime.open_session() as session:
        linked_user = User(
            id=uuid.uuid4(),
            account_id=account_id,
            display_name="Linked Legacy User",
            timezone="UTC",
        )
        session.add(linked_user)
        session.commit()

    response = client.get("/api/me/groups", headers=_authorization(token))
    assert response.status_code == 200
    assert response.json() == []
    with auth_sqlite_runtime.open_session() as session:
        assert session.query(User).count() == 1


def test_legacy_users_and_groups_are_isolated_from_accounts(
    auth_sqlite_runtime: DatabaseRuntime,
) -> None:
    with auth_sqlite_runtime.open_session() as session:
        legacy_user_id = uuid.uuid4()
        legacy_user = User(
            id=legacy_user_id,
            display_name="Legacy Aragon",
            timezone="UTC",
        )
        group = Group(id=uuid.uuid4(), name="Fellowship", timezone="UTC")
        membership = GroupMembership(
            group_id=group.id,
            user_id=legacy_user.id,
            role=MembershipRole.OWNER,
            display_order=0,
        )
        session.add_all([legacy_user, group, membership])
        session.commit()

        clerk_account = resolve_or_provision_account(
            session=session,
            provider="clerk",
            provider_subject="user_fellowship_clerk",
            email="clerk@fellowship.org",
            display_name="Clerk Aragon",
        )

        assert clerk_account.id != legacy_user_id
        assert session.query(User).count() == 1
        assert session.query(Account).count() == 1
        assert session.query(AccountIdentity).count() == 1
        assert session.get(User, legacy_user_id).display_name == "Legacy Aragon"


def test_idempotent_account_provisioning(
    auth_sqlite_runtime: DatabaseRuntime,
) -> None:
    with auth_sqlite_runtime.open_session() as session:
        first = resolve_or_provision_account(
            session=session,
            provider="clerk",
            provider_subject="user_unique_1",
            email="unique@example.com",
        )
        second = resolve_or_provision_account(
            session=session,
            provider="clerk",
            provider_subject="user_unique_1",
            email="unique@example.com",
        )

        assert first.id == second.id
        assert session.query(Account).count() == 1
        assert session.query(AccountIdentity).count() == 1
