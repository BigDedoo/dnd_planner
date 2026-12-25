"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { format, startOfMonth } from "date-fns";
import { CalendarDays, Download, TriangleAlert } from "lucide-react";

import { AppPage } from "@/components/AppShell";
import { monthDays, weekdays } from "@/components/group/GroupCalendar";
import { MonthBar } from "@/components/group/MonthBar";
import { MobileScheduleAgenda } from "@/components/MobileScheduleAgenda";
import { Notices, type Notice } from "@/components/Notices";
import { SessionRow } from "@/components/SessionRow";
import { answerTone } from "@/lib/answers";
import {
    availabilityForConfirmedSession,
    availabilityLabel,
    groupSessionDayHref,
    isConfirmedSessionMismatch,
    selectedScheduleDayForMonth,
    sessionsForScheduleDay,
    upcomingConfirmedSessions,
} from "@/lib/mySchedule";
import { canEnterPlanner } from "@/lib/onboarding";
import { longDay, sessionName, today as currentDay, withOwnReply } from "@/lib/sessionDisplay";
import { useSessionReplies } from "@/lib/useSessionReplies";
import {
    downloadPersonalScheduleIcs,
    fetchGroupMonthAvailability,
    fetchMyConfirmedSessions,
    fetchMyGroups,
    fetchOnboardingStatus,
    type Availability,
    type MyConfirmedSession,
} from "@/services/api";

const LAST_SUPPORTED_DAY = "9999-12-31";
const FIRST_SESSIONS_SHOWN = 5;

export default function MySchedulePage() {
    const { getToken, isLoaded } = useAuth();
    const router = useRouter();
    const [month, setMonth] = useState(() => startOfMonth(new Date()));
    const [selectedDay, setSelectedDay] = useState(currentDay);
    const [upcoming, setUpcoming] = useState<MyConfirmedSession[]>([]);
    const [monthSessions, setMonthSessions] = useState<MyConfirmedSession[]>([]);
    const [availability, setAvailability] = useState<Availability[]>([]);
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const [isReady, setIsReady] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<Notice | null>(null);
    const [showAll, setShowAll] = useState(false);

    const { reply, failure, clearFailure } = useSessionReplies((target, status) => {
        const change = (all: MyConfirmedSession[]) => all.map((session) =>
            session.group_id === target.group_id && session.day === target.day ? withOwnReply(session, status) : session
        );
        setUpcoming(change);
        setMonthSessions(change);
    });

    const monthKey = format(month, "yyyy-MM");
    useEffect(() => {
        let active = true;
        const loadSchedule = async () => {
            if (!isLoaded) return;
            try {
                const token = await getToken();
                const onboarding = await fetchOnboardingStatus(token);
                if (!canEnterPlanner(onboarding)) {
                    router.replace("/onboarding?next=/schedule");
                    return;
                }
                const [year, monthNumber] = monthKey.split("-").map(Number);
                const lastDay = String(new Date(year, monthNumber, 0).getDate()).padStart(2, "0");
                const [groups, futureSessions, sessionsThisMonth] = await Promise.all([
                    fetchMyGroups(token),
                    fetchMyConfirmedSessions(currentDay(), LAST_SUPPORTED_DAY, token),
                    fetchMyConfirmedSessions(`${monthKey}-01`, `${monthKey}-${lastDay}`, token),
                ]);
                const upcomingSessions = upcomingConfirmedSessions(futureSessions, currentDay());
                const groupIds = new Set(groups.map((group) => group.id));
                const groupMonths = new Set([...upcomingSessions, ...sessionsThisMonth]
                    .filter((session) => groupIds.has(session.group_id))
                    .map((session) => `${session.group_id}:${session.day.slice(0, 7)}`));
                const answers = await Promise.all([...groupMonths].map((groupMonth) => {
                    const [groupId, sessionMonth] = groupMonth.split(":");
                    const [sessionYear, sessionMonthNumber] = sessionMonth.split("-").map(Number);
                    return fetchGroupMonthAvailability(groupId, sessionYear, sessionMonthNumber, token);
                }));
                if (!active) return;
                setCurrentUserId(onboarding.user_id);
                setUpcoming(upcomingSessions);
                setMonthSessions(sessionsThisMonth);
                setAvailability(answers.flat());
                setError(null);
                setIsReady(true);
            } catch (failure) {
                if (!active) return;
                console.error("Failed to load My Schedule:", failure);
                setError("Your schedule could not be loaded. Please refresh the page.");
            }
        };
        void loadSchedule();
        return () => { active = false; };
    }, [monthKey, getToken, isLoaded, router]);

    const showMonth = (next: Date) => {
        setMonth(startOfMonth(next));
        setSelectedDay((day) => selectedScheduleDayForMonth(day, format(next, "yyyy-MM"), currentDay()));
    };

    const showToday = () => {
        setMonth(startOfMonth(new Date()));
        setSelectedDay(currentDay());
    };

    const downloadSchedule = async () => {
        try {
            await downloadPersonalScheduleIcs(await getToken(), currentDay());
        } catch (downloadError) {
            console.error("Failed to download schedule:", downloadError);
            setNotice({ tone: "bad", message: "Your calendar file could not be downloaded. Please try again." });
        }
    };

    const answerFor = (session: MyConfirmedSession) => availabilityForConfirmedSession(session, availability, currentUserId);
    const today = currentDay();
    const { blanks, days } = monthDays(month);

    return (
        <AppPage active="schedule">
            <div className="page-head">
                <div>
                    <h1>My schedule</h1>
                    <p>The sessions of all your groups in one place.</p>
                </div>
                <div className="page-head-actions">
                    <button type="button" onClick={() => void downloadSchedule()} className="btn"><Download size={17} aria-hidden="true" />Export upcoming (.ics)</button>
                </div>
            </div>

            {error ? <p role="alert" data-tone="bad" className="message">{error}</p> : !isReady ? <>
                <p role="status" className="sr-only">Loading your schedule…</p>
                <div className="skeleton h-[220px]" />
                <div className="skeleton mt-8 h-[620px]" />
            </> : <>
                <section aria-labelledby="upcoming-heading">
                    <h2 id="upcoming-heading" className="mb-3.5">Upcoming sessions</h2>
                    {upcoming.length === 0 ? <p className="empty-note">No upcoming sessions.</p> : (
                        <ul className="session-list">
                            {upcoming.slice(0, showAll ? undefined : FIRST_SESSIONS_SHOWN).map((session) => {
                                const answer = answerFor(session);
                                return (
                                    <SessionRow key={session.id} session={session} href={groupSessionDayHref(session)} groupName={session.group_name} onReply={(status) => reply(session, status)}>
                                        <p className="mt-1 flex flex-wrap gap-2">
                                            <span data-tone={answerTone(answer)} className="badge">You that day: {availabilityLabel(answer)}</span>
                                            {isConfirmedSessionMismatch(answer) && <span data-tone="bad" className="badge"><TriangleAlert size={14} aria-hidden="true" />Conflict</span>}
                                        </p>
                                    </SessionRow>
                                );
                            })}
                        </ul>
                    )}
                    {upcoming.length > FIRST_SESSIONS_SHOWN && <button type="button" onClick={() => setShowAll(!showAll)} aria-expanded={showAll} className="btn-text mt-1">{showAll ? "Show fewer" : `Show all ${upcoming.length} sessions`}</button>}
                </section>

                <section aria-label="Session calendar" className="panel calendar mt-8">
                    <MonthBar month={month} onChange={showMonth} onToday={showToday} />
                    <div className="month-grid">
                        {weekdays.map((weekday) => <b key={weekday}>{weekday}</b>)}
                        {Array.from({ length: blanks }, (_, index) => <span key={`blank-${index}`} />)}
                        {days.map((day) => {
                            const sessions = sessionsForScheduleDay(monthSessions, day);
                            const hasConflict = sessions.some((session) => isConfirmedSessionMismatch(answerFor(session)));
                            return (
                                <div key={day} data-today={day === today || undefined} data-selected={day === selectedDay || undefined} className="day schedule-day">
                                    <span className="day-number">{Number(day.slice(8))}</span>
                                    {sessions.map((session) => {
                                        const conflict = isConfirmedSessionMismatch(answerFor(session));
                                        const text = `${session.start_time ? `${session.start_time.slice(0, 5)} ` : ""}${session.group_name}`;
                                        return (
                                            <Link key={session.id} href={groupSessionDayHref(session)} data-tone={conflict ? "bad" : undefined} aria-label={`${text}, ${sessionName(session)}, ${longDay(day)}${conflict ? ", availability conflict" : ""}`} title={`${sessionName(session)} · ${session.group_name}`}>
                                                {conflict ? <TriangleAlert size={13} aria-hidden="true" /> : <CalendarDays size={13} aria-hidden="true" />}
                                                <span>{text}</span>
                                            </Link>
                                        );
                                    })}
                                    <button type="button" onClick={() => setSelectedDay(day)} aria-pressed={day === selectedDay} className="schedule-day-select">
                                        <span className="sr-only">{longDay(day)}, {sessions.length} {sessions.length === 1 ? "session" : "sessions"}{hasConflict && ", availability conflict"}</span>
                                        <span aria-hidden="true">{Number(day.slice(8))}</span>
                                        <small aria-hidden="true" data-tone={hasConflict ? "bad" : undefined}>{sessions.length > 0 && `● ${sessions.length}${hasConflict ? " !" : ""}`}</small>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                    <MobileScheduleAgenda day={selectedDay} sessions={monthSessions} availability={availability} currentUserId={currentUserId} />
                </section>
            </>}
            <Notices notices={[{ notice: failure, onClose: clearFailure }, { notice, onClose: () => setNotice(null) }]} />
        </AppPage>
    );
}
