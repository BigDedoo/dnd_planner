import { eachDayOfInterval, endOfMonth, format, getDay, startOfMonth } from "date-fns";
import { CalendarDays, ExternalLink, Users } from "lucide-react";

import { ToneSign } from "@/components/Choices";
import { MonthBar } from "@/components/group/MonthBar";
import { answerLabel, answerTone, availabilityLevel, type DayCounts } from "@/lib/answers";
import type { AvailabilityAnswer } from "@/lib/availabilityQueue";
import { nextAnswer } from "@/lib/ownAvailability";
import { longDay } from "@/lib/sessionDisplay";

export const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function monthDays(month: Date) {
    const first = startOfMonth(month);
    return {
        blanks: (getDay(first) + 6) % 7,
        days: eachDayOfInterval({ start: first, end: endOfMonth(month) }).map((day) => format(day, "yyyy-MM-dd")),
    };
}

export interface CalendarDay {
    counts: DayCounts;
    own: AvailabilityAnswer;
    /** Start time, or "Session" when the session has no time yet. */
    session: string | null;
    /** Names of the other groups with a session that day. */
    otherGroups: string[];
}

/** Longer groups get one bar instead of one piece per player. */
const MAX_PIECES = 8;

export function GroupCalendar({ month, today, selectedDay, memberCount, busy = false, id, dayInfo, onSelect, onAnswer, onMonthChange, onToday }: {
    month: Date;
    today: string;
    selectedDay: string;
    memberCount: number;
    busy?: boolean;
    id?: string;
    dayInfo: (day: string) => CalendarDay;
    onSelect: (day: string) => void;
    onAnswer: (day: string, answer: AvailabilityAnswer) => void;
    onMonthChange: (month: Date) => void;
    onToday: () => void;
}) {
    const { blanks, days } = monthDays(month);

    return (
        <section id={id} tabIndex={-1} aria-label="Group calendar" aria-busy={busy} className="panel calendar">
            <MonthBar month={month} onChange={onMonthChange} onToday={onToday} />
            <p className="calendar-hint">Use the box to change your answer. Select the date to see who can play.</p>
            <div className="month-grid">
                {weekdays.map((weekday) => <b key={weekday}>{weekday}</b>)}
                {Array.from({ length: blanks }, (_, index) => <span key={`blank-${index}`} />)}
                {days.map((day) => (
                    <DayCell
                        key={day}
                        day={day}
                        info={dayInfo(day)}
                        memberCount={memberCount}
                        isToday={day === today}
                        isSelected={day === selectedDay}
                        onSelect={onSelect}
                        onAnswer={onAnswer}
                    />
                ))}
            </div>
            <div className="legend">
                <span><Users size={16} aria-hidden="true" />Available / {memberCount}</span>
                <span><CalendarDays size={15} aria-hidden="true" />Session</span>
                <span><ExternalLink size={14} aria-hidden="true" />Other group</span>
            </div>
            <div aria-label="Your answers" role="group" className="legend">
                {["Available", "Maybe", "No", null].map((answer) => (
                    <span key={answer ?? "none"} data-tone={answerTone(answer)} className="text-tone"><ToneSign tone={answerTone(answer)} />{answerLabel(answer)}</span>
                ))}
            </div>
        </section>
    );
}

function DayCell({ day, info, memberCount, isToday, isSelected, onSelect, onAnswer }: {
    day: string;
    info: CalendarDay;
    memberCount: number;
    isToday: boolean;
    isSelected: boolean;
    onSelect: (day: string) => void;
    onAnswer: (day: string, answer: AvailabilityAnswer) => void;
}) {
    const { counts, own, session, otherGroups } = info;
    const name = longDay(day);
    const next = nextAnswer(own);
    const details = [
        `${counts.available} of ${memberCount} available`,
        counts.maybe > 0 && `${counts.maybe} maybe`,
        session && `session ${session === "Session" ? "planned" : `at ${session}`}`,
        otherGroups.length > 0 && `other session with ${otherGroups.join(", ")}`,
    ].filter(Boolean).join(", ");

    return (
        <div className="day" data-selected={isSelected || undefined} data-today={isToday || undefined}>
            <button type="button" onClick={() => onSelect(day)} aria-label={`${name}: ${details}`} aria-pressed={isSelected} aria-current={isToday ? "date" : undefined} className="day-select" />
            <span aria-hidden="true" className="day-number">{Number(day.slice(8))}</span>
            <button
                type="button"
                onClick={() => onAnswer(day, next)}
                aria-label={`Your answer for ${name}: ${answerLabel(own)}. ${next === null ? "Clear it" : `Change to ${answerLabel(next)}`}.`}
                data-tone={answerTone(own)}
                className="day-answer"
            >
                <ToneSign tone={answerTone(own)} />
            </button>
            {(session || otherGroups.length > 0) && (
                <span aria-hidden="true" className="day-event">
                    {session && <CalendarDays size={13} />}
                    {otherGroups.length > 0 && <ExternalLink size={13} />}
                    <span>{session ?? "Other group"}</span>
                </span>
            )}
            <span aria-hidden="true" data-level={availabilityLevel(counts.available, memberCount) ?? undefined} className="day-count">
                {memberCount <= MAX_PIECES
                    ? <span className="day-bar">{Array.from({ length: memberCount }, (_, index) => <i key={index} data-filled={index < counts.available || undefined} />)}</span>
                    : <span className="day-bar"><i style={{ background: `linear-gradient(90deg, var(--level, var(--line)) ${(counts.available / memberCount) * 100}%, var(--line) 0)` }} /></span>}
                <span>{counts.available > 0 ? `${counts.available}/${memberCount}` : counts.maybe > 0 ? `${counts.maybe} ?` : "–"}</span>
            </span>
        </div>
    );
}
