"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { format, startOfMonth } from "date-fns";
import { ArrowRight, CalendarDays, ChevronDown, Dices, Sparkles } from "lucide-react";

import { BestDates } from "@/components/group/BestDates";
import { DayPanel } from "@/components/group/DayPanel";
import { GroupCalendar } from "@/components/group/GroupCalendar";
import { SessionDialog } from "@/components/group/SessionDialog";
import { dayCounts } from "@/lib/answers";
import type { AvailabilityAnswer } from "@/lib/availabilityQueue";
import { rankBestDates } from "@/lib/bestDates";
import { isStacked, jumpTo } from "@/lib/jumpTo";
import { selectedScheduleDayForMonth } from "@/lib/mySchedule";
import { ownAnswer, withOwnAnswers } from "@/lib/ownAvailability";
import { newSampleSession, sampleAvailability, sampleGroup, sampleMonth } from "@/lib/sampleGroup";
import { shortDay, today as currentDay, withOwnReply } from "@/lib/sessionDisplay";
import type { SessionDetails } from "@/services/api";

const steps = [
    { target: "demo-calendar", Icon: CalendarDays, title: "Mark your days", text: "Available, maybe or unavailable. Your answers can count for all your groups, or just one." },
    { target: "demo-best", Icon: Sparkles, title: "Find the best date", text: "The days most people can play rise to the top, so nobody has to count replies." },
    { target: "demo-session", Icon: Dices, title: "Schedule and reply", text: "Pick a date and a time. Everyone answers Going, Maybe or Declined in one place." },
];

const HIGHLIGHT_MS = 2200;
const me = sampleGroup.members[0];
const noChange = () => () => undefined;

/** The group page with a made-up group. Everything stays in this component and is gone after a reload. */
export function InteractiveGroupDemo() {
    // The sample depends on today's date, which only the visitor's browser knows.
    const isInBrowser = useSyncExternalStore(noChange, () => true, () => false);
    const [round, setRound] = useState(0);

    const showStep = (target: string) => {
        const part = document.getElementById(target);
        if (!part) return;
        jumpTo(part, isStacked() ? "start" : "center");
        part.classList.add("demo-spot");
        window.setTimeout(() => part.classList.remove("demo-spot"), HIGHLIGHT_MS);
    };

    return (
        <section id="demo" tabIndex={-1} aria-labelledby="demo-heading" className="demo">
            <div className="demo-head">
                <h2 id="demo-heading">Try it with a sample group</h2>
                <p>Mark your days, pick a date, schedule a session and reply. Nothing here is saved.</p>
            </div>
            <ul className="demo-steps">
                {steps.map(({ target, Icon, title, text }) => (
                    <li key={target}>
                        <span className="emblem"><Icon size={22} aria-hidden="true" /></span>
                        <h3>{title}</h3>
                        <p>{text}</p>
                        <button type="button" onClick={() => showStep(target)} aria-label={`Show me: ${title}`} className="btn-text">Show me<ArrowRight size={15} aria-hidden="true" /></button>
                    </li>
                ))}
            </ul>
            <div className="demo-frame">
                <div className="demo-bar">
                    <div><strong>{sampleGroup.name}</strong><span>Sample group, {sampleGroup.members.length} players</span></div>
                    <button type="button" onClick={() => setRound((count) => count + 1)} className="btn-text">Start over</button>
                </div>
                {isInBrowser ? <SampleWorkspace key={round} /> : <div className="demo-loading" />}
            </div>
        </section>
    );
}

function SampleWorkspace() {
    const [sample] = useState(() => sampleMonth(new Date()));
    const [month, setMonth] = useState(sample.month);
    const [selectedDay, setSelectedDay] = useState(sample.selectedDay);
    const [answers, setAnswers] = useState<Record<string, AvailabilityAnswer>>({});
    const [sessions, setSessions] = useState(sample.sessions);
    const [isEditing, setIsEditing] = useState(false);
    const dayPanelRef = useRef<HTMLElement>(null);

    const today = currentDay();
    const monthKey = format(month, "yyyy-MM");
    const availability = useMemo(() => withOwnAnswers(
        sampleAvailability(month), sampleGroup, Object.entries(answers).filter(([day]) => day.startsWith(monthKey))
    ), [answers, month, monthKey]);
    const bestDates = rankBestDates(availability, sampleGroup.members.length, today, new Set(sessions.map((session) => session.day)));
    const sessionOn = (day: string) => sessions.find((session) => session.day === day);
    const othersOn = (day: string) => sample.otherSessions.filter((session) => session.day === day);
    const selectedSession = sessionOn(selectedDay);

    const answer = (day: string, value: AvailabilityAnswer) => setAnswers((all) => ({ ...all, [day]: value }));
    const selectDay = (day: string) => {
        setSelectedDay(day);
        if (isStacked()) window.requestAnimationFrame(() => jumpTo(dayPanelRef.current));
    };
    const showMonth = (next: Date) => {
        setMonth(startOfMonth(next));
        setSelectedDay((day) => selectedScheduleDayForMonth(day, format(next, "yyyy-MM"), today));
    };
    const save = (details: SessionDetails) => {
        setSessions((all) => selectedSession
            ? all.map((session) => session.day === selectedDay ? { ...session, ...details } : session)
            : [...all, newSampleSession(selectedDay, details)]);
        setIsEditing(false);
    };
    const cancel = () => {
        if (!window.confirm("Cancel this session?")) return;
        setSessions((all) => all.filter((session) => session.day !== selectedDay));
        setIsEditing(false);
    };

    return (
        <div className="workspace">
            <div>
                <BestDates id="demo-best" dates={bestDates} memberCount={sampleGroup.members.length} selectedDay={selectedDay} hasOtherSession={(day) => othersOn(day).length > 0} onSelect={selectDay}>
                    <button type="button" onClick={() => jumpTo(dayPanelRef.current)} className="btn-text phone-only"><span className="sr-only">Go to </span>{shortDay(selectedDay)}<ChevronDown size={15} aria-hidden="true" /></button>
                </BestDates>
                <GroupCalendar
                    id="demo-calendar"
                    month={month}
                    today={today}
                    selectedDay={selectedDay}
                    memberCount={sampleGroup.members.length}
                    dayInfo={(day) => ({
                        counts: dayCounts(availability, day),
                        own: ownAnswer(availability, sampleGroup, day),
                        session: sessionOn(day)?.start_time?.slice(0, 5) ?? null,
                        otherGroups: othersOn(day).map((session) => session.group_name),
                    })}
                    onSelect={selectDay}
                    onAnswer={answer}
                    onMonthChange={showMonth}
                    onToday={() => { setMonth(startOfMonth(new Date())); setSelectedDay(today); }}
                />
            </div>
            <DayPanel
                panelRef={dayPanelRef}
                sessionId="demo-session"
                day={selectedDay}
                group={sampleGroup}
                availability={availability}
                session={selectedSession}
                otherSessions={othersOn(selectedDay)}
                canManage
                onAnswer={(value) => answer(selectedDay, value)}
                onReply={(reply) => setSessions((all) => all.map((session) => session.day === selectedDay ? withOwnReply(session, reply, me) : session))}
                onEditSession={() => setIsEditing(true)}
                onBackToCalendar={() => jumpTo(document.getElementById("demo-calendar"))}
            />
            {isEditing && <SessionDialog day={selectedDay} timezone={sampleGroup.timezone} session={selectedSession} onSave={save} onCancelSession={cancel} onClose={() => setIsEditing(false)} />}
        </div>
    );
}
