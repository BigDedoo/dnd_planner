"use client";

import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { format, parseISO, startOfMonth } from "date-fns";
import { ChevronDown, ChevronRight, UserPlus } from "lucide-react";

import { AppPage } from "@/components/AppShell";
import { AvailabilityModeControl } from "@/components/AvailabilityModeControl";
import { AddToCalendar } from "@/components/group/AddToCalendar";
import { BestDates } from "@/components/group/BestDates";
import { DayPanel } from "@/components/group/DayPanel";
import { GroupBanner } from "@/components/group/GroupBanner";
import { GroupCalendar } from "@/components/group/GroupCalendar";
import { MembersDialog } from "@/components/group/MembersDialog";
import { SessionDialog } from "@/components/group/SessionDialog";
import { Modal } from "@/components/Modal";
import { Notices, type Notice } from "@/components/Notices";
import { OwnerInviteCard } from "@/components/OwnerInviteCard";
import { dayCounts } from "@/lib/answers";
import { confirmedAvailabilityModeChange } from "@/lib/availabilityMode";
import type { AvailabilityAnswer } from "@/lib/availabilityQueue";
import { rankBestDates } from "@/lib/bestDates";
import { otherGroupConfirmedSessionsForDay } from "@/lib/confirmedSessions";
import { isStacked, jumpTo } from "@/lib/jumpTo";
import { selectedScheduleDayForMonth } from "@/lib/mySchedule";
import { canEnterPlanner } from "@/lib/onboarding";
import { ownAnswer, withOwnAnswers } from "@/lib/ownAvailability";
import { shortDay, today as currentDay, withOwnReply } from "@/lib/sessionDisplay";
import { useAnswerQueue } from "@/lib/useAnswerQueue";
import { useSessionReplies } from "@/lib/useSessionReplies";
import {
    cancelGroupSession,
    confirmGroupSession,
    fetchGroupConfirmedSessions,
    fetchGroupDetail,
    fetchGroupMonthAvailability,
    fetchMyConfirmedSessions,
    fetchMyGroups,
    fetchOnboardingStatus,
    TooManyChangesError,
    updateGroupAvailability,
    updateGroupSession,
    updateOwnAvailabilityMode,
    type Availability,
    type AvailabilityMode,
    type ConfirmedSession,
    type GroupDetail,
    type GroupMember,
    type MyConfirmedSession,
    type MyGroup,
    type SessionDetails,
} from "@/services/api";

export default function GroupWorkspacePage({ params }: { params: Promise<{ groupId: string }> }) {
    const { groupId } = use(params);
    // A new group starts from a clean page, so nothing from the last one can show or save here.
    return <GroupWorkspace key={groupId} groupId={groupId} />;
}

function GroupWorkspace({ groupId }: { groupId: string }) {
    const { getToken, isLoaded } = useAuth();
    const router = useRouter();
    const requestedDay = useSearchParams().get("day");

    const [group, setGroup] = useState<GroupDetail | null>(null);
    const [groups, setGroups] = useState<MyGroup[]>([]);
    const [error, setError] = useState<string | null>(null);

    const [month, setMonth] = useState(() => startOfMonth(new Date()));
    const [selectedDay, setSelectedDay] = useState(currentDay);
    const [loadedMonth, setLoadedMonth] = useState<string | null>(null);
    const [reload, setReload] = useState(0);
    const [availability, setAvailability] = useState<Availability[]>([]);
    const [sessions, setSessions] = useState<ConfirmedSession[]>([]);
    const [mySessions, setMySessions] = useState<MyConfirmedSession[]>([]);

    const [openWindow, setOpenWindow] = useState<"members" | "invite" | "session" | null>(null);
    const [sessionError, setSessionError] = useState<string | null>(null);
    const [isSavingSession, setIsSavingSession] = useState(false);
    const [isModeUpdating, setIsModeUpdating] = useState(false);
    const [modeError, setModeError] = useState<string | null>(null);
    const [notice, setNotice] = useState<Notice | null>(null);
    const [monthNotice, setMonthNotice] = useState<Notice | null>(null);
    const [failedAnswers, setFailedAnswers] = useState<Array<[day: string, answer: AvailabilityAnswer]>>([]);

    const [selectionCount, setSelectionCount] = useState(0);
    const dayPanelRef = useRef<HTMLElement>(null);

    const { queue: answerQueue, busy: isSavingAnswers } = useAnswerQueue(
        async (day, answer) => updateGroupAvailability(groupId, day, answer, await getToken()),
        (day, refused, restored, failure) => {
            console.error("Failed to update availability:", failure);
            if (!group) return;
            setAvailability((entries) => withOwnAnswers(entries, group, [[day, restored]]));
            setFailedAnswers((failed) => [...failed.filter(([failedDay]) => failedDay !== day), [day, refused]]);
        },
    );

    const me = group?.members.find((member) => member.id === group.current_user_id);
    const replies = useSessionReplies((target, reply) => {
        const isTarget = (session: ConfirmedSession) => session.group_id === target.group_id && session.day === target.day;
        setSessions((all) => all.map((session) => isTarget(session) ? withOwnReply(session, reply, me) : session));
        setMySessions((all) => all.map((session) => isTarget(session) ? withOwnReply(session, reply, me) : session));
    });

    useEffect(() => {
        let active = true;
        const loadGroup = async () => {
            if (!isLoaded) return;
            try {
                const token = await getToken();
                const onboarding = await fetchOnboardingStatus(token);
                if (!canEnterPlanner(onboarding)) {
                    router.replace(`/onboarding?next=/groups/${groupId}`);
                    return;
                }
                const [detail, myGroups] = await Promise.all([fetchGroupDetail(groupId, token), fetchMyGroups(token)]);
                if (!active) return;
                setGroup(detail);
                setGroups(myGroups);
                setError(null);
            } catch (failure) {
                if (!active) return;
                console.error("Failed to load group:", failure);
                const message = failure instanceof Error ? failure.message : "";
                setError(message.includes("403") ? "You are not a member of this group." : "The group could not be loaded. Please try again.");
            }
        };
        void loadGroup();
        return () => { active = false; };
    }, [isLoaded, getToken, groupId, router]);

    useEffect(() => {
        if (!requestedDay || !/^\d{4}-\d{2}-\d{2}$/.test(requestedDay)) return;
        const date = parseISO(requestedDay);
        if (Number.isNaN(date.getTime())) return;
        setMonth(startOfMonth(date));
        setSelectedDay(requestedDay);
    }, [requestedDay]);

    const monthKey = format(month, "yyyy-MM");
    useEffect(() => {
        let active = true;
        const loadMonth = async () => {
            if (!isLoaded || !group) return;
            try {
                const token = await getToken();
                const mark = answerQueue.mark();
                const [year, monthNumber] = monthKey.split("-").map(Number);
                const start = `${monthKey}-01`;
                const end = `${monthKey}-${String(new Date(year, monthNumber, 0).getDate()).padStart(2, "0")}`;
                const [answers, groupSessions, personalSessions] = await Promise.all([
                    fetchGroupMonthAvailability(groupId, year, monthNumber, token),
                    fetchGroupConfirmedSessions(groupId, start, end, token),
                    fetchMyConfirmedSessions(start, end, token),
                ]);
                if (!active) return;
                setAvailability(withOwnAnswers(answers, group, answerQueue.changedSince(mark)));
                setSessions(groupSessions);
                setMySessions(personalSessions);
                setMonthNotice(null);
                setLoadedMonth(monthKey);
            } catch (failure) {
                if (!active) return;
                console.error("Failed to load the month:", failure);
                setMonthNotice({
                    tone: "bad",
                    message: "This month could not be loaded.",
                    action: { label: "Retry", run: () => setReload((count) => count + 1) },
                });
            }
        };
        void loadMonth();
        return () => { active = false; };
    }, [isLoaded, getToken, groupId, monthKey, group, answerQueue, reload]);

    // On small screens, opening a day moves down to it.
    useEffect(() => {
        if (selectionCount === 0 || !isStacked()) return;
        const frame = window.requestAnimationFrame(() => jumpTo(dayPanelRef.current));
        return () => window.cancelAnimationFrame(frame);
    }, [selectionCount]);

    const selectDay = (day: string) => {
        setSelectedDay(day);
        setSelectionCount((count) => count + 1);
    };

    const showMonth = (next: Date) => {
        setMonth(startOfMonth(next));
        setSelectedDay((day) => selectedScheduleDayForMonth(day, format(next, "yyyy-MM"), currentDay()));
    };

    const showToday = () => {
        setMonth(startOfMonth(new Date()));
        setSelectedDay(currentDay());
    };

    const setOwnAnswer = (day: string, answer: AvailabilityAnswer) => {
        if (!group || isModeUpdating) return;
        const others = otherGroupConfirmedSessionsForDay(mySessions, groupId, day);
        setNotice(others.length > 0 && answer !== null && answer !== "No"
            ? { message: `You already have a session with ${others.map((session) => session.group_name).join(", ")} on ${shortDay(day)}.` }
            : null);
        setFailedAnswers((failed) => failed.filter(([failedDay]) => failedDay !== day));
        setAvailability((entries) => withOwnAnswers(entries, group, [[day, answer]]));
        answerQueue.set(day, answer, ownAnswer(availability, group, day));
    };

    const switchMode = async (target: AvailabilityMode): Promise<boolean> => {
        if (!group || isModeUpdating || isSavingAnswers) return false;
        if (target === group.current_user_availability_mode) return true;
        setModeError(null);
        setIsModeUpdating(true);
        try {
            const next = await confirmedAvailabilityModeChange(
                target, group.name, group.current_user_separate_availability_initialized,
                (message) => window.confirm(message),
                async (mode) => (await updateOwnAvailabilityMode(groupId, mode, await getToken())).availability_mode,
            );
            if (!next) return false;
            setFailedAnswers([]);
            setLoadedMonth(null);
            // The calendar loads again, because it now shows the answers of the other mode.
            setGroup({
                ...group,
                current_user_availability_mode: next,
                current_user_separate_availability_initialized: group.current_user_separate_availability_initialized || next === "separate",
            });
            setNotice({ message: next === "separate" ? `${group.name} now has its own answers.` : `${group.name} now uses your Global answers.` });
            return true;
        } catch (failure) {
            setModeError(failure instanceof Error ? failure.message : "Could not change your availability mode.");
            return false;
        } finally {
            setIsModeUpdating(false);
        }
    };

    const selectedSession = sessions.find((session) => session.day === selectedDay);
    const canManage = group?.role === "owner" || group?.role === "organizer";

    const changeSession = async (change: () => Promise<void>, failureMessage: string) => {
        if (!canManage || isSavingSession) return;
        setSessionError(null);
        setIsSavingSession(true);
        try {
            await change();
            setOpenWindow(null);
        } catch (failure) {
            console.error("Failed to change the session:", failure);
            setSessionError(failure instanceof TooManyChangesError ? failure.message : failureMessage);
        } finally {
            setIsSavingSession(false);
        }
    };

    const saveSession = (details: SessionDetails) => void changeSession(async () => {
        const save = selectedSession ? updateGroupSession : confirmGroupSession;
        const saved = await save(groupId, selectedDay, details, await getToken());
        const replace = <T extends ConfirmedSession>(all: T[], session: T) => [...all.filter((other) => other.id !== session.id), session];
        setSessions((all) => replace(all, saved));
        setMySessions((all) => replace(all, { ...saved, group_name: group?.name || "" }));
    }, "Could not save the session. What you typed is still here, so please try again.");

    const cancelSession = () => {
        if (!selectedSession || !window.confirm("Cancel this session? Your group will see that it is cancelled.")) return;
        void changeSession(async () => {
            await cancelGroupSession(groupId, selectedDay, await getToken());
            setSessions((all) => all.filter((session) => session.id !== selectedSession.id));
            setMySessions((all) => all.filter((session) => session.id !== selectedSession.id));
        }, "Could not cancel the session. Please try again.");
    };

    const renameMe = (member: GroupMember) => {
        setGroup((detail) => detail && { ...detail, members: detail.members.map((other) => other.id === member.id ? member : other) });
        setAvailability((entries) => entries.map((entry) => entry.user_id === member.id ? { ...entry, user_name: member.display_name } : entry));
    };

    const today = currentDay();
    const isMonthReady = loadedMonth === monthKey;
    const memberCount = group?.members.length ?? 0;
    const bestDates = useMemo(() => {
        const firstDay = `${monthKey}-01`;
        return rankBestDates(
            availability.filter((entry) => entry.date.startsWith(monthKey)),
            memberCount,
            today > firstDay ? today : firstDay,
            new Set(sessions.map((session) => session.day)),
        );
    }, [availability, memberCount, monthKey, sessions, today]);

    const clearNotice = useCallback(() => setNotice(null), []);

    if (error) return (
        <AppPage active="groups">
            <div className="panel mx-auto my-14 grid max-w-lg justify-items-center gap-3 p-8 text-center">
                <h1 className="text-[26px]">This group could not be opened</h1>
                <p className="text-muted">{error}</p>
                <Link href="/app" className="btn btn-primary mt-2">Back to my groups</Link>
            </div>
        </AppPage>
    );

    if (!group) return (
        <AppPage active="groups">
            <p role="status" className="sr-only">Loading the group…</p>
            <div className="skeleton my-6 h-[147px]" />
            <div className="workspace"><div className="skeleton h-[720px]" /><div className="skeleton h-[560px]" /></div>
        </AppPage>
    );

    return (
        <AppPage active="groups">
            <GroupBanner group={group} groups={groups} page="" onShowMembers={() => setOpenWindow("members")}>
                {group.role === "owner" && <button type="button" onClick={() => setOpenWindow("invite")} aria-haspopup="dialog" className="btn"><UserPlus size={18} aria-hidden="true" />Invite</button>}
            </GroupBanner>

            <div className="workspace">
                <div>
                    <BestDates
                        dates={isMonthReady ? bestDates : []}
                        loading={!isMonthReady}
                        memberCount={memberCount}
                        selectedDay={selectedDay}
                        hasOtherSession={(day) => otherGroupConfirmedSessionsForDay(mySessions, groupId, day).length > 0}
                        onSelect={selectDay}
                    >
                        <button type="button" onClick={() => jumpTo(dayPanelRef.current)} className="btn-text phone-only"><span className="sr-only">Go to </span>{shortDay(selectedDay)}<ChevronDown size={15} aria-hidden="true" /></button>
                    </BestDates>
                    <GroupCalendar
                        id="calendar"
                        month={month}
                        today={today}
                        selectedDay={selectedDay}
                        memberCount={memberCount}
                        busy={!isMonthReady}
                        dayInfo={(day) => {
                            const session = sessions.find((candidate) => candidate.day === day);
                            return {
                                counts: dayCounts(availability, day),
                                own: ownAnswer(availability, group, day),
                                session: session ? session.start_time?.slice(0, 5) ?? "Session" : null,
                                otherGroups: otherGroupConfirmedSessionsForDay(mySessions, groupId, day).map((other) => other.group_name),
                            };
                        }}
                        onSelect={selectDay}
                        onAnswer={setOwnAnswer}
                        onMonthChange={showMonth}
                        onToday={showToday}
                    />
                </div>

                <DayPanel
                    panelRef={dayPanelRef}
                    day={selectedDay}
                    group={group}
                    availability={availability}
                    session={selectedSession}
                    otherSessions={otherGroupConfirmedSessionsForDay(mySessions, groupId, selectedDay)}
                    canManage={canManage}
                    answersLocked={isModeUpdating}
                    modeControl={<AvailabilityModeControl mode={group.current_user_availability_mode} updating={isModeUpdating || isSavingAnswers} error={modeError} onSwitch={switchMode} />}
                    membersButton={<button type="button" onClick={() => setOpenWindow("members")} aria-haspopup="dialog" className="btn-text">Members<ChevronRight size={15} aria-hidden="true" /></button>}
                    sessionActions={selectedSession && <AddToCalendar session={selectedSession} groupName={group.name} />}
                    onAnswer={(answer) => setOwnAnswer(selectedDay, answer)}
                    onReply={(reply) => selectedSession && replies.reply(selectedSession, reply)}
                    onEditSession={() => { setSessionError(null); setOpenWindow("session"); }}
                    onBackToCalendar={() => jumpTo(document.getElementById("calendar"))}
                />
            </div>

            {openWindow === "session" && (
                <SessionDialog
                    key={selectedSession?.id ?? selectedDay}
                    day={selectedDay}
                    timezone={group.timezone}
                    session={selectedSession}
                    saving={isSavingSession}
                    error={sessionError}
                    onSave={saveSession}
                    onCancelSession={cancelSession}
                    onClose={() => setOpenWindow(null)}
                />
            )}
            {openWindow === "members" && (
                <MembersDialog
                    group={group}
                    onRenamed={renameMe}
                    onInvite={group.role === "owner" ? () => setOpenWindow("invite") : undefined}
                    onClose={() => setOpenWindow(null)}
                />
            )}
            {/* Stays loaded while closed: a new invite code can only be read once. */}
            {group.role === "owner" && (
                <Modal open={openWindow === "invite"} title="Invite players" onClose={() => setOpenWindow(null)} keepMounted>
                    <OwnerInviteCard groupId={groupId} groupName={group.name} />
                </Modal>
            )}

            <Notices notices={[
                {
                    notice: failedAnswers.length === 0 ? null : {
                        tone: "bad",
                        message: `Not saved for ${failedAnswers.map(([day]) => shortDay(day)).join(", ")}. The previous answer is back.`,
                        action: { label: "Retry", run: () => { for (const [day, answer] of failedAnswers) setOwnAnswer(day, answer); } },
                    },
                    onClose: () => setFailedAnswers([]),
                },
                { notice: replies.failure, onClose: replies.clearFailure },
                { notice: monthNotice, onClose: () => setMonthNotice(null) },
                { notice, onClose: clearNotice },
            ]} />
        </AppPage>
    );
}
