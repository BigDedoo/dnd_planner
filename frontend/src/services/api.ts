import { TERMS_REQUIRED_EVENT } from "@/lib/onboarding";

const API_BASE = "/api";

export interface Availability {
    group_id: string;
    group_name: string;
    user_name: string;
    user_id?: string;
    date: string; // ISO date string YYYY-MM-DD
    status: string; // "Available" | "Maybe" | "No"
}

export interface TermsStatus {
    current_terms_version: string;
    terms_accepted: boolean;
    terms_version: string | null;
    terms_accepted_at: string | null;
}

export interface AccountInfo extends TermsStatus {
    id: string;
    email: string | null;
    username: string | null;
    display_name: string | null;
}

export type SessionReminderMinutes = 60 | 180 | 720 | 1440 | 4320 | 10080 | null;
export interface NotificationPreferences {
    session_reminder_minutes: SessionReminderMinutes;
    important_session_emails_enabled: boolean;
}

export async function fetchNotificationPreferences(token?: string | null): Promise<NotificationPreferences> {
    const res = await plannerFetch(`${API_BASE}/me/notification-preferences`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
    });
    if (!res.ok) return groupMutationError(res, "Could not load reminder preferences. Please refresh to try again.");
    return res.json();
}

export async function updateNotificationPreferences(value: SessionReminderMinutes, token?: string | null): Promise<NotificationPreferences> {
    const res = await plannerFetch(`${API_BASE}/me/notification-preferences`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ session_reminder_minutes: value }),
    });
    if (!res.ok) return groupMutationError(res, "Could not save reminder preferences. Please try again.");
    return res.json();
}

export async function updateImportantSessionEmails(enabled: boolean, token?: string | null): Promise<NotificationPreferences> {
    const res = await plannerFetch(`${API_BASE}/me/notification-preferences`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ important_session_emails_enabled: enabled }),
    });
    if (!res.ok) return groupMutationError(res, "Could not save important session email preference. Please try again.");
    return res.json();
}

export type BillingInterval = "month" | "year";
export interface Membership {
    billing_enabled: boolean;
    plan: "free" | "supporter";
    owned_groups: number;
    owned_group_limit: number | null;
    subscription: {
        status: string;
        billing_interval: BillingInterval | null;
        current_period_end: string | null;
        cancel_at_period_end: boolean;
    } | null;
    can_manage_billing: boolean;
    free_owned_group_limit: number | null;
    prices: { month: string; year: string } | null;
    gift_url: string | null;
}

export async function fetchMembership(token?: string | null): Promise<Membership> {
    const res = await plannerFetch(`${API_BASE}/me/membership`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
    });
    if (!res.ok) return groupMutationError(res, "Could not load your membership. Please refresh to try again.");
    return res.json();
}

export async function startMembershipCheckout(interval: BillingInterval, token?: string | null): Promise<string> {
    const res = await plannerFetch(`${API_BASE}/billing/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ interval }),
    });
    if (!res.ok) return groupMutationError(res, "Could not start checkout. Please try again.");
    return (await res.json()).url;
}

export async function openBillingPortal(token?: string | null): Promise<string> {
    const res = await plannerFetch(`${API_BASE}/billing/portal`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return groupMutationError(res, "Could not open billing. Please try again.");
    return (await res.json()).url;
}

export interface MyGroup {
    id: string;
    name: string;
    timezone: string;
    role: GroupRole;
    member_count: number;
}

export interface GroupMember {
    id: string;
    display_name: string;
    nickname: string | null;
    role: GroupRole;
    display_order: number;
}

export interface GroupDetail {
    id: string;
    name: string;
    timezone: string;
    role: GroupRole;
    current_user_id: string;
    current_user_availability_mode: AvailabilityMode;
    current_user_separate_availability_initialized: boolean;
    members: GroupMember[];
}

export type AvailabilityMode = "global" | "separate";

export type GroupRole = "owner" | "organizer" | "member";

export interface ConfirmedSession {
    id: string;
    group_id: string;
    day: string;
    confirmed_by_user_id: string;
    confirmed_at: string;
    title?: string | null;
    start_time?: string | null;
    duration_minutes?: number | null;
    starts_at_utc?: string | null;
    ends_at_utc?: string | null;
    group_timezone?: string;
    notes?: string | null;
    updated_at?: string;
    cancelled_at?: string | null;
    cancelled_by_user_id?: string | null;
    my_rsvp?: SessionRsvpStatus | null;
    rsvps?: SessionRsvp[];
}

export interface MyConfirmedSession extends ConfirmedSession {
    group_name: string;
}

export type SessionRsvpStatus = "going" | "maybe" | "declined";

export interface SessionRsvp {
    user_id: string;
    display_name: string;
    status: SessionRsvpStatus;
    responded_at: string;
}

export interface SessionDetails {
    title?: string | null;
    start_time?: string | null;
    duration_minutes?: number | null;
    notes?: string | null;
}

export interface GroupMutation {
    id: string;
    name: string;
    timezone: string;
    role: GroupRole;
}

export interface GroupInviteCode {
    code: string;
    created_at: string;
    use_count: number;
}

export interface GroupInviteStatus {
    active: boolean;
    created_at: string | null;
    use_count: number | null;
}

export interface JoinedGroup extends GroupMutation {
    joined: boolean;
}

export interface InvitePreview {
    group_name: string;
}

export interface OnboardingStatus extends TermsStatus {
    linked: boolean;
    suggested_display_name: string | null;
    user_id: string | null;
}

export async function fetchCurrentAccount(token?: string | null): Promise<AccountInfo> {
    const headers: Record<string, string> = {};
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await plannerFetch(`${API_BASE}/me`, { headers });
    if (!res.ok) throw new Error("Failed to fetch account info");
    return res.json();
}

export async function fetchOnboardingStatus(token?: string | null): Promise<OnboardingStatus> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/onboarding`, { headers });
    if (!res.ok) throw new Error("Failed to load onboarding status");
    return res.json();
}

export async function acceptTerms(version: string, token?: string | null): Promise<TermsStatus> {
    const response = await plannerFetch(`${API_BASE}/me/terms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ terms_version: version }),
    });
    if (!response.ok) throw new Error(response.status === 409
        ? "The Terms have changed. Refresh and read the current version before agreeing."
        : "Could not record your agreement. Please try again.");
    return response.json();
}

export async function downloadMyData(token?: string | null): Promise<void> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const response = await plannerFetch(`${API_BASE}/me/export`, { headers, cache: "no-store" });
    if (!response.ok) throw new Error("Could not export your data");
    const url = URL.createObjectURL(await response.blob());
    const anchor = document.createElement("a");
    try {
        anchor.href = url;
        anchor.download = "dnd-planner-personal-data.json";
        document.body.appendChild(anchor);
        anchor.click();
    } finally {
        anchor.remove();
        // Allow the browser to consume the blob before releasing it.
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

export async function completeOnboarding(
    displayName: string,
    token?: string | null
): Promise<OnboardingStatus> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/onboarding`, {
        method: "POST",
        headers,
        body: JSON.stringify({ display_name: displayName }),
    });
    if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.detail || "Could not complete onboarding");
    }
    return res.json();
}

export async function fetchMyGroups(token?: string | null): Promise<MyGroup[]> {
    const headers: Record<string, string> = {};
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await plannerFetch(`${API_BASE}/me/groups`, { headers });
    if (!res.ok) throw new Error("Failed to fetch user groups");
    return res.json();
}

export async function createGroup(
    payload: { name: string; description?: string; timezone?: string; nickname?: string },
    token?: string | null
): Promise<GroupMutation> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
    });
    if (res.status === 403) return groupMutationError(res, "You own as many groups as your plan allows.", GroupLimitError);
    if (!res.ok) return groupMutationError(res, "Failed to create group");
    return res.json();
}

export async function joinGroupWithCode(
    code: string,
    nickname: string | undefined,
    token?: string | null
): Promise<JoinedGroup> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/join`, {
        method: "POST",
        headers,
        body: JSON.stringify({ code, nickname }),
    });
    if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.detail || "Could not join this group");
    }
    return res.json();
}

export async function previewGroupInvite(
    code: string,
    token?: string | null
): Promise<InvitePreview> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/group-invites/preview`, {
        method: "POST",
        headers,
        body: JSON.stringify({ code }),
    });
    if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.detail || "Invite code is invalid or has been revoked");
    }
    return res.json();
}

export async function fetchGroupDetail(groupId: string, token?: string | null): Promise<GroupDetail> {
    const headers: Record<string, string> = {};
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}`, { headers });
    if (!res.ok) throw new Error("Failed to fetch group details");
    return res.json();
}

export async function fetchGroupMonthAvailability(
    groupId: string,
    year: number,
    month: number,
    token?: string | null
): Promise<Availability[]> {
    const headers: Record<string, string> = {};
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/availability/${year}/${month}?t=${new Date().getTime()}`, {
        headers,
    });
    if (!res.ok) throw new Error("Failed to fetch group availability");
    return res.json();
}

export async function updateGroupAvailability(
    groupId: string,
    date: string,
    status: string | null,
    token?: string | null
): Promise<{ status: string; new_state: string | null }> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/availability`, {
        method: "POST",
        headers,
        body: JSON.stringify({ date, status }),
    });
    if (!res.ok) return groupMutationError(res, "Failed to update availability");
    return res.json();
}

export async function updateOwnAvailabilityMode(
    groupId: string,
    availabilityMode: AvailabilityMode,
    token?: string | null
): Promise<{ availability_mode: AvailabilityMode }> {
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/me/availability-mode`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ availability_mode: availabilityMode }),
    });
    if (!res.ok) return groupMutationError(res, "Could not change your availability mode");
    return res.json();
}

export async function updateOwnGroupNickname(
    groupId: string,
    nickname: string | null,
    token?: string | null
): Promise<GroupMember> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/me`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ nickname }),
    });
    if (!res.ok) throw new Error("Could not update your group nickname");
    return res.json();
}

/** The change was refused, and nothing was saved, because of a rate limit. */
export class TooManyChangesError extends Error {}

async function sessionMutationError(res: Response, fallback: string): Promise<never> {
    if (res.status !== 429) return groupMutationError(res, fallback);
    const body = await res.json().catch(() => null);
    throw new TooManyChangesError(body?.detail || "Too many session changes. Please try again later.");
}

/** The account already owns as many groups as its plan allows. */
export class GroupLimitError extends Error {}

async function groupMutationError(res: Response, fallback: string, ErrorType: new (message: string) => Error = Error): Promise<never> {
    const body = await res.json().catch(() => null);
    if (Array.isArray(body?.detail)) {
        throw new Error(body.detail.map((error: { msg?: string }) => error.msg || fallback).join("; "));
    }
    throw new ErrorType(body?.detail || fallback);
}

export async function updateGroupName(
    groupId: string,
    name: string,
    token?: string | null
): Promise<GroupMutation> {
    return updateGroupSettings(groupId, { name }, token);
}

export async function updateGroupSettings(
    groupId: string,
    changes: { name?: string; timezone?: string },
    token?: string | null
): Promise<GroupMutation> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(changes),
    });
    if (!res.ok) return groupMutationError(res, "Could not update group settings");
    return res.json();
}

export async function leaveGroup(groupId: string, token?: string | null): Promise<void> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/leave`, {
        method: "POST",
        headers,
    });
    if (!res.ok) return groupMutationError(res, "Could not leave the group");
}

export async function removeGroupMember(
    groupId: string,
    memberUserId: string,
    token?: string | null
): Promise<void> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/members/${memberUserId}`, {
        method: "DELETE",
        headers,
    });
    if (!res.ok) return groupMutationError(res, "Could not remove this member");
}

export async function updateGroupMemberRole(
    groupId: string,
    memberUserId: string,
    role: Exclude<GroupRole, "owner">,
    token?: string | null
): Promise<GroupMember> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/members/${memberUserId}/role`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ role }),
    });
    if (!res.ok) return groupMutationError(res, "Could not update this member's role");
    return res.json();
}

export async function transferGroupOwnership(
    groupId: string,
    userId: string,
    token?: string | null
): Promise<GroupMutation> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/transfer-ownership`, {
        method: "POST",
        headers,
        body: JSON.stringify({ user_id: userId }),
    });
    if (!res.ok) return groupMutationError(res, "Could not transfer ownership");
    return res.json();
}

export async function deleteGroup(groupId: string, token?: string | null): Promise<void> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}`, {
        method: "DELETE",
        headers,
    });
    if (!res.ok) return groupMutationError(res, "Could not delete the group");
}

export async function fetchGroupAdminAvailability(
    groupId: string,
    start: string,
    end: string,
    token?: string | null
): Promise<Availability[]> {
    const headers: Record<string, string> = {};
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/admin/availability?start=${start}&end=${end}`, {
        headers,
    });
    if (!res.ok) throw new Error("Failed to fetch group admin availability");
    return res.json();
}

export async function fetchGroupConfirmedSessions(
    groupId: string,
    start: string,
    end: string,
    token?: string | null,
    includeCancelled = false
): Promise<ConfirmedSession[]> {
    const headers: Record<string, string> = {};
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await plannerFetch(
        `${API_BASE}/groups/${groupId}/confirmed-sessions?start=${start}&end=${end}&include_cancelled=${includeCancelled}`,
        { headers }
    );
    if (!res.ok) throw new Error("Failed to fetch confirmed sessions");
    return res.json();
}

export async function fetchMyConfirmedSessions(
    start: string,
    end: string,
    token?: string | null,
    includeCancelled = false
): Promise<MyConfirmedSession[]> {
    const headers: Record<string, string> = {};
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await plannerFetch(
        `${API_BASE}/me/confirmed-sessions?start=${start}&end=${end}&include_cancelled=${includeCancelled}`,
        { headers }
    );
    if (!res.ok) throw new Error("Failed to fetch your confirmed sessions");
    return res.json();
}

export function groupSessionIcsUrl(groupId: string, day: string): string {
    return `${API_BASE}/groups/${groupId}/confirmed-sessions/${day}/calendar.ics`;
}

export function personalScheduleIcsUrl(start?: string, end?: string): string {
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    const query = params.toString();
    return `${API_BASE}/me/confirmed-sessions.ics${query ? `?${query}` : ""}`;
}

async function downloadCalendar(
    url: string,
    filename: string,
    token?: string | null
): Promise<void> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(url, { headers });
    if (!res.ok) throw new Error("Failed to export calendar");
    const objectUrl = URL.createObjectURL(await res.blob());
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(objectUrl);
}

export function downloadGroupSessionIcs(
    groupId: string,
    day: string,
    token?: string | null
): Promise<void> {
    return downloadCalendar(groupSessionIcsUrl(groupId, day), `dnd-planner-${day}.ics`, token);
}

export function downloadPersonalScheduleIcs(
    token?: string | null,
    start?: string,
    end?: string
): Promise<void> {
    return downloadCalendar(
        personalScheduleIcsUrl(start, end),
        "dnd-planner-schedule.ics",
        token
    );
}

export async function confirmGroupSession(
    groupId: string,
    day: string,
    details?: SessionDetails,
    token?: string | null
): Promise<ConfirmedSession> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/confirmed-sessions/${day}`, {
        method: "PUT",
        headers,
        body: details ? JSON.stringify(details) : undefined,
    });
    if (!res.ok) return sessionMutationError(res, "Failed to confirm session");
    return res.json();
}

export async function updateGroupSession(
    groupId: string,
    day: string,
    details: SessionDetails,
    token?: string | null
): Promise<ConfirmedSession> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/confirmed-sessions/${day}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(details),
    });
    if (!res.ok) return sessionMutationError(res, "Failed to update session");
    return res.json();
}

export async function updateOwnSessionRsvp(
    groupId: string,
    day: string,
    status: SessionRsvpStatus,
    token?: string | null
): Promise<ConfirmedSession> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/confirmed-sessions/${day}/rsvp`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ status }),
    });
    if (!res.ok) return groupMutationError(res, "Failed to update RSVP");
    return res.json();
}

export async function cancelGroupSession(
    groupId: string,
    day: string,
    token?: string | null
): Promise<{ status: string }> {
    const headers: Record<string, string> = {};
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/confirmed-sessions/${day}`, {
        method: "DELETE",
        headers,
    });
    if (!res.ok) return sessionMutationError(res, "Failed to cancel confirmed session");
    return res.json();
}

export async function fetchGroupInviteStatus(
    groupId: string,
    token?: string | null
): Promise<GroupInviteStatus> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/invite`, { headers });
    if (!res.ok) throw new Error("Failed to load invite status");
    return res.json();
}

export async function generateGroupInvite(
    groupId: string,
    token?: string | null
): Promise<GroupInviteCode> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/invite`, {
        method: "POST",
        headers,
    });
    if (!res.ok) return groupMutationError(res, "Could not create the invite link");
    return res.json();
}

export async function revokeGroupInvite(
    groupId: string,
    token?: string | null
): Promise<{ status: string }> {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await plannerFetch(`${API_BASE}/groups/${groupId}/invite`, {
        method: "DELETE",
        headers,
    });
    if (!res.ok) return groupMutationError(res, "Could not revoke the invite");
    return res.json();
}

/** Stale tabs also return to the Terms flow when the backend requires renewal. */
async function plannerFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const response = await fetch(input, init);
    if (response.status === 403) {
        const body = await response.clone().json().catch(() => null);
        if (body?.detail?.code === "terms_acceptance_required") {
            if (typeof window !== "undefined") {
                window.dispatchEvent(new Event(TERMS_REQUIRED_EVENT));
            }
            throw new Error("Please review and agree to the current Terms of Use.");
        }
    }
    return response;
}
