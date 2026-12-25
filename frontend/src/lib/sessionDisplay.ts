import { format, parseISO } from "date-fns";

import type { ConfirmedSession, SessionRsvpStatus } from "@/services/api";
import { addMinutesToTime, timeToMinutes } from "./sessionTimes";

export const today = () => format(new Date(), "yyyy-MM-dd");

function withYear(day: string, pattern: string): string {
    const otherYear = day.slice(0, 4) !== String(new Date().getFullYear());
    return format(parseISO(day), otherYear ? `${pattern} yyyy` : pattern);
}

/** Saturday 9 January, with the year when it is not this year. */
export const longDay = (day: string) => withYear(day, "EEEE d MMMM");

/** Sat 9 Jan, with the year when it is not this year. */
export const shortDay = (day: string) => withYear(day, "EEE d MMM");

type SessionText = Pick<ConfirmedSession, "title" | "start_time" | "duration_minutes">;

export function sessionName(session: Pick<SessionText, "title">): string {
    return session.title?.trim() || "Group session";
}

/** 19:00 – 23:00, or null when the session has no time yet. */
export function sessionHours(session: SessionText): string | null {
    if (!session.start_time) return null;
    const start = session.start_time.slice(0, 5);
    if (!session.duration_minutes) return start;
    const pastMidnight = (timeToMinutes(start) ?? 0) + session.duration_minutes >= 24 * 60;
    return `${start} – ${addMinutesToTime(start, session.duration_minutes)}${pastMidnight ? " (next day)" : ""}`;
}

/** The session with the user's own reply replaced. */
export function withOwnReply<T extends ConfirmedSession>(
    session: T,
    reply: SessionRsvpStatus | null,
    me?: { id: string; display_name: string }
): T {
    if (!me || !session.rsvps) return { ...session, my_rsvp: reply };
    const others = session.rsvps.filter((rsvp) => rsvp.user_id !== me.id);
    return {
        ...session,
        my_rsvp: reply,
        rsvps: reply === null ? others : [...others, {
            user_id: me.id,
            display_name: me.display_name,
            status: reply,
            responded_at: new Date().toISOString(),
        }],
    };
}
