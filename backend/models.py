from __future__ import annotations

import uuid
from datetime import date, datetime, time
from enum import StrEnum

import sqlalchemy as sa
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

NAMING_CONVENTION = {
    "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_N_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = sa.MetaData(naming_convention=NAMING_CONVENTION)


class MembershipRole(StrEnum):
    OWNER = "owner"
    ORGANIZER = "organizer"
    MEMBER = "member"


class AvailabilityStatus(StrEnum):
    AVAILABLE = "available"
    MAYBE = "maybe"
    UNAVAILABLE = "unavailable"


class AvailabilityMode(StrEnum):
    GLOBAL = "global"
    SEPARATE = "separate"


class SessionRsvpStatus(StrEnum):
    GOING = "going"
    MAYBE = "maybe"
    DECLINED = "declined"


class SessionNotificationKind(StrEnum):
    SCHEDULED = "session_scheduled"
    CHANGED = "session_changed"
    CANCELLED = "session_cancelled"
    UPCOMING_REMINDER = "upcoming_session_reminder"
    MISSING_RSVP_REMINDER = "missing_rsvp_reminder"


def _enum_values(enum_class: type[StrEnum]) -> list[str]:
    return [member.value for member in enum_class]


membership_role_type = sa.Enum(
    MembershipRole,
    name="membership_role",
    native_enum=False,
    create_constraint=False,
    validate_strings=True,
    values_callable=_enum_values,
    length=16,
)

availability_status_type = sa.Enum(
    AvailabilityStatus,
    name="availability_status",
    native_enum=False,
    create_constraint=False,
    validate_strings=True,
    values_callable=_enum_values,
    length=16,
)

availability_mode_type = sa.Enum(
    AvailabilityMode,
    name="availability_mode",
    native_enum=False,
    create_constraint=False,
    validate_strings=True,
    values_callable=_enum_values,
    length=16,
)

session_rsvp_status_type = sa.Enum(
    SessionRsvpStatus,
    name="session_rsvp_status",
    native_enum=False,
    create_constraint=False,
    validate_strings=True,
    values_callable=_enum_values,
    length=16,
)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        sa.CheckConstraint(
            "session_reminder_minutes IS NULL OR session_reminder_minutes IN (60, 180, 720, 1440, 4320, 10080)",
            name="ck_users_session_reminder_minutes",
        ),
        sa.CheckConstraint(
            "btrim(display_name) <> ''",
            name="ck_users_display_name_not_blank",
        ),
        sa.CheckConstraint(
            "(auth_provider IS NULL AND auth_subject IS NULL) OR "
            "(auth_provider IS NOT NULL AND auth_subject IS NOT NULL "
            "AND btrim(auth_provider) <> '' AND btrim(auth_subject) <> '')",
            name="ck_users_auth_identity_pair",
        ),
        sa.UniqueConstraint(
            "auth_provider",
            "auth_subject",
            name="uq_users_auth_identity",
        ),
        sa.CheckConstraint(
            "email IS NULL OR btrim(email) <> ''",
            name="ck_users_email_not_blank",
        ),
        sa.CheckConstraint(
            "btrim(timezone) <> ''",
            name="ck_users_timezone_not_blank",
        ),
        sa.Index(
            "uq_users_email_normalized",
            sa.text("lower(email)"),
            unique=True,
            postgresql_where=sa.text("email IS NOT NULL"),
            sqlite_where=sa.text("email IS NOT NULL"),
        ),
        sa.Index("ix_users_display_name", "display_name"),
        sa.Index(
            "uq_users_account_id",
            "account_id",
            unique=True,
            postgresql_where=sa.text("account_id IS NOT NULL"),
            sqlite_where=sa.text("account_id IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    account_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "accounts.id",
            name="fk_users_account_id_accounts",
            ondelete="SET NULL",
        ),
        nullable=True,
    )
    auth_provider: Mapped[str | None] = mapped_column(sa.String(50), nullable=True)
    auth_subject: Mapped[str | None] = mapped_column(sa.String(255), nullable=True)
    email: Mapped[str | None] = mapped_column(sa.String(320), nullable=True)
    display_name: Mapped[str] = mapped_column(sa.String(120), nullable=False)
    session_reminder_minutes: Mapped[int | None] = mapped_column(
        sa.Integer().evaluates_none(),
        nullable=True,
        default=1440,
        server_default=sa.text("1440"),
    )
    important_session_emails_enabled: Mapped[bool] = mapped_column(
        sa.Boolean(), nullable=False, default=True, server_default=sa.true()
    )
    timezone: Mapped[str] = mapped_column(
        sa.String(64),
        nullable=False,
        default="UTC",
        server_default=sa.text("'UTC'"),
    )
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
        onupdate=sa.func.now(),
    )

    account: Mapped[Account | None] = relationship(back_populates="user")
    memberships: Mapped[list[GroupMembership]] = relationship(
        back_populates="user",
        passive_deletes="all",
    )
    confirmed_sessions: Mapped[list[ConfirmedSession]] = relationship(
        back_populates="confirmed_by_user",
        foreign_keys="ConfirmedSession.confirmed_by_user_id",
        passive_deletes="all",
    )
    created_group_invites: Mapped[list[GroupInvite]] = relationship(
        back_populates="created_by_user",
        passive_deletes="all",
    )
    availability_entries: Mapped[list[Availability]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    session_rsvps: Mapped[list[SessionRsvp]] = relationship(
        back_populates="user",
        passive_deletes="all",
    )
    session_notifications: Mapped[list[SessionNotificationDelivery]] = relationship(
        back_populates="recipient_user",
        passive_deletes="all",
    )
    pending_session_emails: Mapped[list[SessionEventEmailOutbox]] = relationship(
        back_populates="recipient_user", passive_deletes="all"
    )
    legacy_profile_recovery: Mapped[LegacyProfileRecovery | None] = relationship(
        back_populates="user",
        uselist=False,
        passive_deletes=True,
    )


class Group(Base):
    __tablename__ = "groups"
    __table_args__ = (
        sa.CheckConstraint(
            "btrim(name) <> ''",
            name="ck_groups_name_not_blank",
        ),
        sa.CheckConstraint(
            "btrim(timezone) <> ''",
            name="ck_groups_timezone_not_blank",
        ),
        sa.Index("ix_groups_name", "name"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    name: Mapped[str] = mapped_column(sa.String(120), nullable=False)
    timezone: Mapped[str] = mapped_column(
        sa.String(64),
        nullable=False,
        default="UTC",
        server_default=sa.text("'UTC'"),
    )
    description: Mapped[str | None] = mapped_column(sa.Text(), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
        onupdate=sa.func.now(),
    )

    memberships: Mapped[list[GroupMembership]] = relationship(
        back_populates="group",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    confirmed_sessions: Mapped[list[ConfirmedSession]] = relationship(
        back_populates="group",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    invites: Mapped[list[GroupInvite]] = relationship(
        back_populates="group",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class GroupMembership(Base):
    __tablename__ = "group_memberships"
    __table_args__ = (
        sa.CheckConstraint(
            "role IN ('owner', 'organizer', 'member')",
            name="ck_group_memberships_role",
        ),
        sa.CheckConstraint(
            "display_order >= 0",
            name="ck_group_memberships_display_order",
        ),
        sa.CheckConstraint(
            "nickname IS NULL OR btrim(nickname) <> ''",
            name="ck_group_memberships_nickname_not_blank",
        ),
        sa.CheckConstraint(
            "availability_mode IN ('global', 'separate')",
            name="ck_group_memberships_availability_mode",
        ),
        sa.UniqueConstraint(
            "group_id",
            "display_order",
            name="uq_group_memberships_display_order",
        ),
        sa.Index("ix_group_memberships_user_id", "user_id"),
        sa.Index("ix_group_memberships_group_role", "group_id", "role"),
        sa.Index(
            "uq_group_memberships_one_owner",
            "group_id",
            unique=True,
            postgresql_where=sa.text("role = 'owner'"),
            sqlite_where=sa.text("role = 'owner'"),
        ),
    )

    group_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "groups.id",
            name="fk_group_memberships_group_id_groups",
            ondelete="CASCADE",
        ),
        primary_key=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "users.id",
            name="fk_group_memberships_user_id_users",
            ondelete="RESTRICT",
        ),
        primary_key=True,
    )
    role: Mapped[MembershipRole] = mapped_column(
        membership_role_type,
        nullable=False,
    )
    nickname: Mapped[str | None] = mapped_column(sa.String(120), nullable=True)
    availability_mode: Mapped[AvailabilityMode] = mapped_column(
        availability_mode_type,
        nullable=False,
        default=AvailabilityMode.GLOBAL,
        server_default=sa.text("'global'"),
    )
    separate_availability_initialized: Mapped[bool] = mapped_column(
        sa.Boolean(), nullable=False, default=False, server_default=sa.false()
    )
    display_order: Mapped[int] = mapped_column(sa.Integer(), nullable=False)
    joined_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )

    group: Mapped[Group] = relationship(back_populates="memberships")
    user: Mapped[User] = relationship(back_populates="memberships")


class Availability(Base):
    __tablename__ = "availability"
    __table_args__ = (
        sa.CheckConstraint(
            "status IN ('available', 'maybe', 'unavailable')",
            name="ck_availability_status",
        ),
        sa.Index("ix_availability_day_user_id", "day", "user_id"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "users.id",
            name="fk_availability_user_id_users",
            ondelete="CASCADE",
        ),
        primary_key=True,
    )
    day: Mapped[date] = mapped_column(sa.Date(), primary_key=True)
    status: Mapped[AvailabilityStatus] = mapped_column(
        availability_status_type,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
        onupdate=sa.func.now(),
    )

    user: Mapped[User] = relationship(back_populates="availability_entries")


class GroupAvailability(Base):
    __tablename__ = "group_availability"
    __table_args__ = (
        sa.ForeignKeyConstraint(
            ["group_id", "user_id"],
            ["group_memberships.group_id", "group_memberships.user_id"],
            name="fk_group_availability_membership",
            ondelete="CASCADE",
        ),
        sa.CheckConstraint(
            "status IN ('available', 'maybe', 'unavailable')",
            name="ck_group_availability_status",
        ),
        sa.Index("ix_group_availability_group_day_user", "group_id", "day", "user_id"),
    )

    group_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True), primary_key=True
    )
    day: Mapped[date] = mapped_column(sa.Date(), primary_key=True)
    status: Mapped[AvailabilityStatus] = mapped_column(
        availability_status_type, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
        onupdate=sa.func.now(),
    )


class ConfirmedSession(Base):
    __tablename__ = "confirmed_sessions"
    __table_args__ = (
        sa.UniqueConstraint(
            "group_id",
            "day",
            name="uq_confirmed_sessions_group_id_day",
        ),
        sa.Index("ix_confirmed_sessions_day", "day"),
        sa.CheckConstraint(
            "duration_minutes IS NULL OR duration_minutes BETWEEN 15 AND 1440",
            name="ck_confirmed_sessions_duration_minutes",
        ),
        sa.CheckConstraint(
            "title IS NULL OR btrim(title) <> ''",
            name="ck_confirmed_sessions_title_not_blank",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    group_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "groups.id",
            name="fk_confirmed_sessions_group_id_groups",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    day: Mapped[date] = mapped_column(sa.Date(), nullable=False)
    confirmed_by_user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "users.id",
            name="fk_confirmed_sessions_confirmed_by_user_id_users",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    confirmed_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )
    title: Mapped[str | None] = mapped_column(sa.String(120), nullable=True)
    start_time: Mapped[time | None] = mapped_column(sa.Time(), nullable=True)
    duration_minutes: Mapped[int | None] = mapped_column(sa.Integer(), nullable=True)
    notes: Mapped[str | None] = mapped_column(sa.Text(), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
        onupdate=sa.func.now(),
    )
    cancelled_at: Mapped[datetime | None] = mapped_column(
        sa.DateTime(timezone=True), nullable=True
    )
    cancelled_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "users.id",
            name="fk_confirmed_sessions_cancelled_by_user_id_users",
            ondelete="RESTRICT",
        ),
        nullable=True,
    )

    group: Mapped[Group] = relationship(back_populates="confirmed_sessions")
    confirmed_by_user: Mapped[User] = relationship(
        back_populates="confirmed_sessions",
        foreign_keys=[confirmed_by_user_id],
    )
    cancelled_by_user: Mapped[User | None] = relationship(
        foreign_keys=[cancelled_by_user_id]
    )
    rsvps: Mapped[list[SessionRsvp]] = relationship(
        back_populates="confirmed_session",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    notification_deliveries: Mapped[list[SessionNotificationDelivery]] = relationship(
        back_populates="confirmed_session",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    pending_emails: Mapped[list[SessionEventEmailOutbox]] = relationship(
        back_populates="confirmed_session", passive_deletes=True
    )


class SessionRsvp(Base):
    __tablename__ = "confirmed_session_rsvps"
    __table_args__ = (
        sa.CheckConstraint(
            "status IN ('going', 'maybe', 'declined')",
            name="ck_confirmed_session_rsvps_status",
        ),
        sa.Index("ix_confirmed_session_rsvps_user_id", "user_id"),
    )

    session_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "confirmed_sessions.id",
            name="fk_confirmed_session_rsvps_session_id_confirmed_sessions",
            ondelete="CASCADE",
        ),
        primary_key=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "users.id",
            name="fk_confirmed_session_rsvps_user_id_users",
            ondelete="RESTRICT",
        ),
        primary_key=True,
    )
    status: Mapped[SessionRsvpStatus] = mapped_column(
        session_rsvp_status_type,
        nullable=False,
    )
    responded_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
        onupdate=sa.func.now(),
    )

    confirmed_session: Mapped[ConfirmedSession] = relationship(back_populates="rsvps")
    user: Mapped[User] = relationship(back_populates="session_rsvps")


class SessionNotificationDelivery(Base):
    __tablename__ = "session_notification_deliveries"
    __table_args__ = (
        sa.CheckConstraint(
            "kind IN ('session_scheduled', 'session_changed', 'session_cancelled', "
            "'upcoming_session_reminder', 'missing_rsvp_reminder')",
            name="ck_session_notification_deliveries_kind",
        ),
        sa.UniqueConstraint(
            "dedupe_key", name="uq_session_notification_deliveries_dedupe_key"
        ),
        sa.Index(
            "ix_session_notification_deliveries_recipient_user_id",
            "recipient_user_id",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    session_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "confirmed_sessions.id",
            name="fk_session_notifications_session_id_sessions",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    recipient_user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "users.id",
            name="fk_session_notifications_recipient_user_id_users",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    kind: Mapped[SessionNotificationKind] = mapped_column(
        sa.Enum(
            SessionNotificationKind,
            name="session_notification_kind",
            native_enum=False,
            create_constraint=False,
            validate_strings=True,
            values_callable=_enum_values,
            length=32,
        ),
        nullable=False,
    )
    dedupe_key: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    delivered_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )

    confirmed_session: Mapped[ConfirmedSession] = relationship(
        back_populates="notification_deliveries"
    )
    recipient_user: Mapped[User] = relationship(back_populates="session_notifications")


class SessionEventEmailOutbox(Base):
    """Pending email only; historical notification deliveries are never replayed."""

    __tablename__ = "session_event_email_outbox"
    __table_args__ = (
        sa.CheckConstraint(
            "kind IN ('session_scheduled', 'session_changed', 'session_cancelled')",
            name="ck_session_event_email_outbox_kind",
        ),
        sa.CheckConstraint(
            "attempt_count >= 0", name="ck_session_event_email_outbox_attempt_count"
        ),
        sa.UniqueConstraint(
            "dedupe_key", name="uq_session_event_email_outbox_dedupe_key"
        ),
        sa.Index(
            "ix_session_event_email_outbox_due",
            "next_attempt_at",
            "created_at",
            "id",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True), primary_key=True, default=uuid.uuid4
    )
    session_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey("confirmed_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    recipient_user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    kind: Mapped[SessionNotificationKind] = mapped_column(
        sa.Enum(
            SessionNotificationKind,
            name="session_notification_kind",
            native_enum=False,
            create_constraint=False,
            validate_strings=True,
            values_callable=_enum_values,
            length=32,
        ),
        nullable=False,
    )
    dedupe_key: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    subject: Mapped[str] = mapped_column(sa.Text(), nullable=False)
    body: Mapped[str] = mapped_column(sa.Text(), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
    )
    attempt_count: Mapped[int] = mapped_column(
        sa.Integer(), nullable=False, default=0, server_default=sa.text("0")
    )
    next_attempt_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
    )

    confirmed_session: Mapped[ConfirmedSession] = relationship(
        back_populates="pending_emails"
    )
    recipient_user: Mapped[User] = relationship(back_populates="pending_session_emails")


class GroupInvite(Base):
    __tablename__ = "group_invites"
    __table_args__ = (
        sa.CheckConstraint("use_count >= 0", name="ck_group_invites_use_count"),
        sa.Index("ix_group_invites_code_hash", "code_hash", unique=True),
        sa.Index(
            "uq_group_invites_one_active",
            "group_id",
            unique=True,
            postgresql_where=sa.text("revoked_at IS NULL"),
            sqlite_where=sa.text("revoked_at IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    group_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "groups.id",
            name="fk_group_invites_group_id_groups",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    code_hash: Mapped[str] = mapped_column(sa.String(64), nullable=False)
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "users.id",
            name="fk_group_invites_created_by_user_id_users",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )
    revoked_at: Mapped[datetime | None] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=True,
    )
    use_count: Mapped[int] = mapped_column(
        sa.Integer(),
        nullable=False,
        default=0,
        server_default=sa.text("0"),
    )

    group: Mapped[Group] = relationship(back_populates="invites")
    created_by_user: Mapped[User] = relationship(back_populates="created_group_invites")


class Account(Base):
    __tablename__ = "accounts"
    __table_args__ = (
        sa.CheckConstraint(
            "(terms_version IS NULL AND terms_accepted_at IS NULL) OR "
            "(terms_version IS NOT NULL AND btrim(terms_version) <> '' "
            "AND terms_accepted_at IS NOT NULL)",
            name="ck_accounts_terms_acceptance_pair",
        ),
        sa.CheckConstraint(
            "email IS NULL OR btrim(email) <> ''",
            name="ck_accounts_email_not_blank",
        ),
        sa.CheckConstraint(
            "display_name IS NULL OR btrim(display_name) <> ''",
            name="ck_accounts_display_name_not_blank",
        ),
        sa.CheckConstraint(
            "username IS NULL OR btrim(username) <> ''",
            name="ck_accounts_username_not_blank",
        ),
        sa.Index(
            "uq_accounts_email_normalized",
            sa.text("lower(email)"),
            unique=True,
            postgresql_where=sa.text("email IS NOT NULL"),
            sqlite_where=sa.text("email IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    email: Mapped[str | None] = mapped_column(sa.String(320), nullable=True)
    username: Mapped[str | None] = mapped_column(sa.String(120), nullable=True)
    display_name: Mapped[str | None] = mapped_column(sa.String(120), nullable=True)
    profile_synced_at: Mapped[datetime | None] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=True,
    )
    terms_version: Mapped[str | None] = mapped_column(sa.String(64), nullable=True)
    terms_accepted_at: Mapped[datetime | None] = mapped_column(
        sa.DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
        onupdate=sa.func.now(),
    )

    identities: Mapped[list[AccountIdentity]] = relationship(
        back_populates="account",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    user: Mapped[User | None] = relationship(
        back_populates="account",
        uselist=False,
    )
    claimed_legacy_profile_recoveries: Mapped[list[LegacyProfileRecovery]] = (
        relationship(
            back_populates="claimed_by_account",
            foreign_keys="LegacyProfileRecovery.claimed_by_account_id",
            passive_deletes="all",
        )
    )


class AccountIdentity(Base):
    __tablename__ = "account_identities"
    __table_args__ = (
        sa.CheckConstraint(
            "btrim(provider) <> ''",
            name="ck_account_identities_provider_not_blank",
        ),
        sa.CheckConstraint(
            "btrim(provider_subject) <> ''",
            name="ck_account_identities_provider_subject_not_blank",
        ),
        sa.UniqueConstraint(
            "provider",
            "provider_subject",
            name="uq_account_identities_provider_subject",
        ),
        sa.Index("ix_account_identities_account_id", "account_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    account_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "accounts.id",
            name="fk_account_identities_account_id_accounts",
            ondelete="CASCADE",
        ),
        nullable=False,
    )
    provider: Mapped[str] = mapped_column(sa.String(50), nullable=False)
    provider_subject: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )

    account: Mapped[Account] = relationship(back_populates="identities")


class LegacyProfileRecovery(Base):
    __tablename__ = "legacy_profile_recoveries"
    __table_args__ = (
        sa.CheckConstraint(
            "(claimed_at IS NULL AND claimed_by_account_id IS NULL) OR "
            "(claimed_at IS NOT NULL AND claimed_by_account_id IS NOT NULL)",
            name="ck_legacy_profile_recoveries_claim_state",
        ),
        sa.Index("ix_legacy_profile_recoveries_claimed_at", "claimed_at"),
        sa.Index(
            "ix_legacy_profile_recoveries_claimed_by_account_id",
            "claimed_by_account_id",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "users.id",
            name="fk_legacy_profile_recoveries_user_id_users",
            ondelete="CASCADE",
        ),
        primary_key=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )
    claimed_at: Mapped[datetime | None] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=True,
    )
    claimed_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "accounts.id",
            name="fk_legacy_profile_recoveries_claimed_by_account_id_accounts",
            ondelete="RESTRICT",
        ),
        nullable=True,
    )

    user: Mapped[User] = relationship(back_populates="legacy_profile_recovery")
    claimed_by_account: Mapped[Account | None] = relationship(
        back_populates="claimed_legacy_profile_recoveries",
        foreign_keys=[claimed_by_account_id],
    )


class BillingCustomer(Base):
    """The Stripe customer that pays for one DnD user's Supporter membership."""

    __tablename__ = "billing_customers"
    __table_args__ = (
        sa.UniqueConstraint(
            "stripe_customer_id",
            name="uq_billing_customers_stripe_customer_id",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "users.id",
            name="fk_billing_customers_user_id_users",
            ondelete="RESTRICT",
        ),
        primary_key=True,
    )
    stripe_customer_id: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )


# past_due keeps the membership while Stripe retries the payment; Stripe moves the
# subscription to canceled or unpaid when its retry schedule gives up.
SUPPORTER_SUBSCRIPTION_STATUSES = frozenset({"active", "trialing", "past_due"})


class BillingSubscription(Base):
    """Latest known Stripe subscription state; signed webhooks keep it current."""

    __tablename__ = "billing_subscriptions"
    __table_args__ = (
        sa.UniqueConstraint(
            "stripe_subscription_id",
            name="uq_billing_subscriptions_stripe_subscription_id",
        ),
        sa.CheckConstraint(
            "billing_interval IS NULL OR billing_interval IN ('month', 'year')",
            name="ck_billing_subscriptions_billing_interval",
        ),
        sa.Index("ix_billing_subscriptions_user_id", "user_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True, native_uuid=True),
        sa.ForeignKey(
            "users.id",
            name="fk_billing_subscriptions_user_id_users",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    stripe_subscription_id: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    status: Mapped[str] = mapped_column(sa.String(32), nullable=False)
    stripe_price_id: Mapped[str | None] = mapped_column(sa.String(255), nullable=True)
    billing_interval: Mapped[str | None] = mapped_column(sa.String(16), nullable=True)
    current_period_end: Mapped[datetime | None] = mapped_column(
        sa.DateTime(timezone=True), nullable=True
    )
    cancel_at_period_end: Mapped[bool] = mapped_column(
        sa.Boolean(), nullable=False, default=False, server_default=sa.false()
    )
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=False,
        server_default=sa.func.now(),
        onupdate=sa.func.now(),
    )
