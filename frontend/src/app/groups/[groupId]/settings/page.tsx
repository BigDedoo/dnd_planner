"use client";

import { canEnterPlanner } from "@/lib/onboarding";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Crown, LogOut, SlidersHorizontal, Trash2, Users } from "lucide-react";

import { AppPage, SurfacePanel } from "@/components/AppShell";
import { Avatar } from "@/components/group/DayPanel";
import { GroupBanner } from "@/components/group/GroupBanner";
import { Notices } from "@/components/Notices";
import { playerCount, roleLabel } from "@/lib/answers";
import { canLeaveGroup, memberManagementActions } from "@/lib/groupManagement";
import {
    deleteGroup,
    fetchGroupDetail,
    fetchMyGroups,
    fetchOnboardingStatus,
    leaveGroup,
    removeGroupMember,
    transferGroupOwnership,
    updateGroupMemberRole,
    updateGroupName,
    updateGroupSettings,
    type GroupDetail,
    type GroupMember,
    type MyGroup,
} from "@/services/api";

export default function GroupSettingsPage({
    params,
}: {
    params: Promise<{ groupId: string }>;
}) {
    const { groupId } = use(params);
    const { getToken, isLoaded } = useAuth();
    const router = useRouter();
    const [group, setGroup] = useState<GroupDetail | null>(null);
    const [groups, setGroups] = useState<MyGroup[]>([]);
    const [name, setName] = useState("");
    const [timezone, setTimezone] = useState("");
    const [transferUserId, setTransferUserId] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const loadGroup = useCallback(async () => {
        if (!isLoaded) return;
        try {
            const token = await getToken();
            const onboarding = await fetchOnboardingStatus(token);
            if (!canEnterPlanner(onboarding)) {
                router.replace(`/onboarding?next=/groups/${groupId}/settings`);
                return;
            }
            const [detail, myGroups] = await Promise.all([fetchGroupDetail(groupId, token), fetchMyGroups(token)]);
            setGroup(detail);
            setGroups(myGroups);
            setName(detail.name);
            setTimezone(detail.timezone);
            setTransferUserId((current) =>
                detail.members.some((member) => member.id === current) ? current : ""
            );
            setError(null);
        } catch (loadError) {
            console.error("Failed to load group settings:", loadError);
            setError("This group’s settings could not be loaded. You may no longer be a member.");
        }
    }, [getToken, groupId, isLoaded, router]);

    useEffect(() => {
        void loadGroup();
    }, [loadGroup]);

    const perform = async (action: () => Promise<void>, successMessage: string) => {
        try {
            setIsSaving(true);
            setError(null);
            setNotice(null);
            await action();
            await loadGroup();
            setNotice(successMessage);
        } catch (actionError) {
            console.error("Group settings update failed:", actionError);
            setError(actionError instanceof Error ? actionError.message : "Could not update group settings.");
        } finally {
            setIsSaving(false);
        }
    };

    const handleRename = () => {
        if (!group || !name.trim()) return;
        void perform(async () => {
            const token = await getToken();
            await updateGroupName(groupId, name, token);
        }, "Group name updated.");
    };

    const handleRoleChange = (member: GroupMember, role: "organizer" | "member") => {
        void perform(async () => {
            const token = await getToken();
            await updateGroupMemberRole(groupId, member.id, role, token);
        }, `${member.display_name} is now ${role === "organizer" ? "an organizer" : "a member"}.`);
    };

    const handleRemove = (member: GroupMember) => {
        if (!window.confirm(`Remove ${member.display_name} from ${group?.name}? The group's current invite code will stop working, so they can't use it to rejoin.`)) return;
        void perform(async () => {
            const token = await getToken();
            await removeGroupMember(groupId, member.id, token);
        }, `${member.display_name} was removed from the group. The previous invite code no longer works.`);
    };

    const handleLeave = () => {
        if (!window.confirm(`Leave ${group?.name}? You will need a new invite to rejoin.`)) return;
        void (async () => {
            try {
                setIsSaving(true);
                const token = await getToken();
                await leaveGroup(groupId, token);
                router.replace("/app");
            } catch (leaveError) {
                setError(leaveError instanceof Error ? leaveError.message : "Could not leave the group.");
                setIsSaving(false);
            }
        })();
    };

    const handleTransfer = () => {
        if (!group || !transferUserId) return;
        const nextOwner = group.members.find((member) => member.id === transferUserId);
        if (!nextOwner || !window.confirm(`Transfer ownership of ${group.name} to ${nextOwner.display_name}? You will become a member.`)) {
            return;
        }
        void perform(async () => {
            const token = await getToken();
            await transferGroupOwnership(groupId, nextOwner.id, token);
        }, `Ownership transferred to ${nextOwner.display_name}. Your permissions have been refreshed.`);
    };

    const handleDelete = () => {
        if (!group || !window.confirm(`Delete ${group.name}? This removes its invites and confirmed sessions. This cannot be undone.`)) {
            return;
        }
        void (async () => {
            try {
                setIsSaving(true);
                const token = await getToken();
                await deleteGroup(groupId, token);
                router.replace("/app");
            } catch (deleteError) {
                setError(deleteError instanceof Error ? deleteError.message : "Could not delete the group.");
                setIsSaving(false);
            }
        })();
    };

    const currentMember = group?.members.find((member) => member.id === group.current_user_id);
    const ownershipCandidates = group?.members.filter((member) => member.id !== group.current_user_id) ?? [];

    if (!group || !currentMember) return (
        <AppPage active="groups">
            {error ? (
                <div className="panel mx-auto my-14 grid max-w-lg justify-items-center gap-3 p-8 text-center">
                    <h1 className="text-[26px]">Settings unavailable</h1>
                    <p role="alert" className="text-muted">{error}</p>
                    <Link href="/app" className="btn btn-primary mt-2">Back to my groups</Link>
                </div>
            ) : <>
                <p role="status" className="sr-only">Loading settings…</p>
                <div className="skeleton my-6 h-[147px]" />
                <div className="skeleton h-[420px]" />
            </>}
        </AppPage>
    );

    const isOwner = group.role === "owner";

    return (
        <AppPage active="groups">
            <GroupBanner group={group} groups={groups} page="/settings" />
            <div className="page-narrow">
                <div className="page-head"><h1>Group settings</h1></div>
                <div className="grid gap-5">
                    <SurfacePanel className="grid gap-4 p-5 sm:p-6">
                        <h2 className="panel-title"><SlidersHorizontal size={19} aria-hidden="true" />General</h2>
                        <div className="settings-line">
                            <label className="field">Group name
                                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} readOnly={!isOwner} disabled={isSaving} aria-describedby="name-help" className="input" />
                            </label>
                            {isOwner && <button type="button" onClick={handleRename} disabled={isSaving || !name.trim() || name.trim() === group.name} className="btn btn-primary">Save name</button>}
                        </div>
                        <p id="name-help" className="hint">{isOwner ? "Shown in calendars, schedules and invites." : "Only the owner can change the name and the timezone."}</p>
                        <div className="settings-line">
                            <label className="field">Group timezone (IANA)
                                <input value={timezone} onChange={(event) => setTimezone(event.target.value)} placeholder="Europe/Paris" maxLength={64} readOnly={!isOwner} disabled={isSaving} aria-describedby="timezone-help" className="input" />
                            </label>
                            {isOwner && <button type="button" onClick={() => void perform(async () => {
                                await updateGroupSettings(groupId, { timezone: timezone.trim() }, await getToken());
                            }, "Group timezone updated.")} disabled={isSaving || !timezone.trim() || timezone.trim() === group.timezone} className="btn btn-primary">Save timezone</button>}
                        </div>
                        <p id="timezone-help" className="hint">Session times use this timezone for calendar exports. Changing it keeps existing session dates and clock times unchanged.</p>
                    </SurfacePanel>

                    <SurfacePanel className="p-5 sm:p-6">
                        <div className="split-row">
                            <h2 className="panel-title"><Users size={19} aria-hidden="true" />Members</h2>
                            <span className="text-sm text-muted">{playerCount(group.members.length)}</span>
                        </div>
                        <ul className="mt-2">
                            {group.members.map((member, index) => {
                                const actions = memberManagementActions(group.role, member.role, member.id === group.current_user_id);
                                return (
                                    <li key={member.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-3">
                                        <Avatar name={member.display_name} index={index} />
                                        <div className="min-w-0 flex-1 basis-40">
                                            <strong className="break-words">{member.display_name}{member.id === group.current_user_id && " (you)"}</strong>
                                            <p className="flex items-center gap-1.5 text-sm text-muted">{member.role === "owner" && <Crown size={14} aria-hidden="true" className="text-accent" />}{roleLabel(member.role)}{member.nickname ? " · uses a nickname here" : ""}</p>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {actions.canPromote && <button type="button" onClick={() => handleRoleChange(member, "organizer")} disabled={isSaving} aria-label={`Make organizer: ${member.display_name}`} className="btn">Make organizer</button>}
                                            {actions.canDemote && <button type="button" onClick={() => handleRoleChange(member, "member")} disabled={isSaving} aria-label={`Make member: ${member.display_name}`} className="btn">Make member</button>}
                                            {actions.canRemove && <button type="button" onClick={() => handleRemove(member)} disabled={isSaving} aria-label={`Remove ${member.display_name}`} className="btn btn-danger">Remove</button>}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </SurfacePanel>

                    <SurfacePanel className="grid gap-4 p-5 sm:p-6">
                        <h2 className="panel-title"><Crown size={19} aria-hidden="true" />Ownership</h2>
                        {!isOwner ? <p className="text-muted">Only the current owner can transfer ownership.</p> : <>
                            <p className="text-muted">Transfer ownership before you leave. The new owner gets full control of the group, and you become a member.</p>
                            {ownershipCandidates.length === 0 ? <p className="text-muted">Invite another player before transferring ownership.</p> : (
                                <div className="settings-line">
                                    <label className="field">New owner
                                        <select value={transferUserId} onChange={(event) => setTransferUserId(event.target.value)} disabled={isSaving} className="input">
                                            <option value="">Select a player</option>
                                            {ownershipCandidates.map((member) => <option key={member.id} value={member.id}>{member.display_name} — {roleLabel(member.role)}</option>)}
                                        </select>
                                    </label>
                                    <button type="button" onClick={handleTransfer} disabled={isSaving || !transferUserId} className="btn">Transfer ownership</button>
                                </div>
                            )}
                        </>}
                    </SurfacePanel>

                    <SurfacePanel className="grid gap-4 p-5 sm:p-6">
                        <h2 className="panel-title"><Trash2 size={19} aria-hidden="true" />Leave or delete</h2>
                        <div className="settings-action">
                            <div><h3>Leave group</h3><p className="text-muted">{canLeaveGroup(group.role) ? "Your account and availability stay as they are." : "Transfer ownership first."}</p></div>
                            {canLeaveGroup(group.role) && <button type="button" onClick={handleLeave} disabled={isSaving} className="btn btn-danger"><LogOut size={16} aria-hidden="true" />Leave</button>}
                        </div>
                        <div className="settings-action border-t border-line pt-4">
                            <div><h3>Delete group</h3><p className="text-muted">{isOwner ? "Deletes this group, its invite and its sessions." : "Only the owner can delete this group."}</p></div>
                            {isOwner && <button type="button" onClick={handleDelete} disabled={isSaving} className="btn btn-danger"><Trash2 size={16} aria-hidden="true" />Delete</button>}
                        </div>
                    </SurfacePanel>
                </div>
            </div>
            <Notices notices={[
                { notice: error ? { tone: "bad", message: error } : null, onClose: () => setError(null) },
                { notice: isSaving ? { message: "Saving…" } : notice ? { message: notice } : null, onClose: () => setNotice(null) },
            ]} />
        </AppPage>
    );
}
