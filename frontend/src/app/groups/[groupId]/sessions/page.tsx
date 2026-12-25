"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { CalendarDays, Pencil } from "lucide-react";

import { AppPage } from "@/components/AppShell";
import { AddToCalendar } from "@/components/group/AddToCalendar";
import { GroupBanner } from "@/components/group/GroupBanner";
import { Notices } from "@/components/Notices";
import { SessionRow } from "@/components/SessionRow";
import { canEnterPlanner } from "@/lib/onboarding";
import { today, withOwnReply } from "@/lib/sessionDisplay";
import { splitGroupSessions } from "@/lib/sessionLists";
import { useSessionReplies } from "@/lib/useSessionReplies";
import {
    fetchGroupConfirmedSessions,
    fetchGroupDetail,
    fetchMyGroups,
    fetchOnboardingStatus,
    type ConfirmedSession,
    type GroupDetail,
    type MyGroup,
    type SessionRsvpStatus,
} from "@/services/api";

const FIRST_DAY = "2000-01-01";
const LAST_DAY = "2100-12-31";

export default function GroupSessionsPage({ params }: { params: Promise<{ groupId: string }> }) {
    const { groupId } = use(params);
    const { getToken, isLoaded } = useAuth();
    const router = useRouter();
    const [group, setGroup] = useState<GroupDetail | null>(null);
    const [groups, setGroups] = useState<MyGroup[]>([]);
    const [sessions, setSessions] = useState<ConfirmedSession[]>([]);
    const [error, setError] = useState<string | null>(null);

    const me = group?.members.find((member) => member.id === group.current_user_id);
    const { reply, failure, clearFailure } = useSessionReplies((target, status) => {
        // A cancelled session and a new one can share the same day.
        setSessions((all) => all.map((session) =>
            session.day === target.day && !session.cancelled_at ? withOwnReply(session, status, me) : session
        ));
    });

    useEffect(() => {
        let active = true;
        const loadSessions = async () => {
            if (!isLoaded) return;
            try {
                const token = await getToken();
                const onboarding = await fetchOnboardingStatus(token);
                if (!canEnterPlanner(onboarding)) {
                    router.replace(`/onboarding?next=/groups/${groupId}/sessions`);
                    return;
                }
                const [detail, myGroups, rows] = await Promise.all([
                    fetchGroupDetail(groupId, token),
                    fetchMyGroups(token),
                    fetchGroupConfirmedSessions(groupId, FIRST_DAY, LAST_DAY, token, true),
                ]);
                if (!active) return;
                setGroup(detail);
                setGroups(myGroups);
                setSessions(rows);
            } catch (failure) {
                if (!active) return;
                console.error("Failed to load sessions:", failure);
                setError("This group's sessions could not be loaded. You may no longer be a member.");
            }
        };
        void loadSessions();
        return () => { active = false; };
    }, [getToken, groupId, isLoaded, router]);

    if (!group) return (
        <AppPage active="groups">
            {error ? (
                <div className="panel mx-auto my-14 grid max-w-lg justify-items-center gap-3 p-8 text-center">
                    <h1 className="text-[26px]">Sessions unavailable</h1>
                    <p role="alert" className="text-muted">{error}</p>
                    <Link href="/app" className="btn btn-primary mt-2">Back to my groups</Link>
                </div>
            ) : <>
                <p role="status" className="sr-only">Loading sessions…</p>
                <div className="skeleton my-6 h-[147px]" />
                <div className="skeleton h-[320px]" />
            </>}
        </AppPage>
    );

    const lists = splitGroupSessions(sessions, today());
    const canManage = group.role === "owner" || group.role === "organizer";
    const shared = { group, onReply: reply };

    return (
        <AppPage active="groups">
            <GroupBanner group={group} groups={groups} page="/sessions" />
            <div className="page-head">
                <div>
                    <h1>Sessions</h1>
                    <p>Your reply to a session is separate from your availability that day.</p>
                </div>
            </div>
            <SessionSection {...shared} title="Upcoming" empty="No upcoming sessions. Pick a date on the calendar to plan one." sessions={lists.upcoming} canManage={canManage} />
            <SessionSection {...shared} title="Past" empty="No past sessions yet." sessions={lists.past} canManage={false} />
            {lists.cancelled.length > 0 && <SessionSection {...shared} title="Cancelled" empty="" sessions={lists.cancelled} canManage={false} />}
            <Notices notices={[{ notice: failure, onClose: clearFailure }]} />
        </AppPage>
    );
}

function SessionSection({ title, empty, sessions, group, canManage, onReply }: {
    title: string;
    empty: string;
    sessions: ConfirmedSession[];
    group: GroupDetail;
    canManage: boolean;
    onReply: (session: ConfirmedSession, reply: SessionRsvpStatus) => void;
}) {
    return (
        <section className="list-section">
            <h2>{title} {sessions.length > 0 && <small>{sessions.length}</small>}</h2>
            {sessions.length === 0 ? <p className="empty-note">{empty}</p> : (
                <ul className="session-list">
                    {sessions.map((session) => {
                        const cancelled = Boolean(session.cancelled_at);
                        const dayHref = `/groups/${group.id}?day=${session.day}`;
                        const count = (status: SessionRsvpStatus) => session.rsvps?.filter((rsvp) => rsvp.status === status).length ?? 0;
                        return (
                            <SessionRow key={session.id} session={session} href={cancelled ? undefined : dayHref} onReply={cancelled ? undefined : (status) => onReply(session, status)}>
                                <p>{count("going")} going · {count("maybe")} maybe · {count("declined")} declined</p>
                                {cancelled ? <span className="badge mt-1.5">Cancelled</span> : (
                                    <div className="session-row-extra">
                                        <AddToCalendar session={session} groupName={group.name} />
                                        <Link href={dayHref} className="btn-text">{canManage ? <Pencil size={15} aria-hidden="true" /> : <CalendarDays size={16} aria-hidden="true" />}{canManage ? "Edit" : "Open day"}</Link>
                                    </div>
                                )}
                            </SessionRow>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
