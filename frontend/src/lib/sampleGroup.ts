import { addDays, addMonths, format, getDay, startOfMonth } from "date-fns";

import type { Availability, ConfirmedSession, GroupDetail, MyConfirmedSession, SessionRsvpStatus } from "@/services/api";

/** The made-up group on the home page. */
const names = ["Alex", "Robin", "Sam", "Charlie", "Morgan"];

export const sampleGroup: GroupDetail = {
    id: "sample",
    name: "Embers of Valdrake",
    timezone: "Europe/Paris",
    role: "owner",
    current_user_id: "player-0",
    current_user_availability_mode: "global",
    current_user_separate_availability_initialized: false,
    members: names.map((name, index) => ({
        id: `player-${index}`,
        display_name: name,
        nickname: null,
        role: index === 0 ? "owner" : index === 1 ? "organizer" : "member",
        display_order: index,
    })),
};

// One letter per player: A available, M maybe, N unavailable, a dot for no answer.
// Rows are weekdays from Monday, and columns are the first to the fifth time that weekday comes up in a month.
const patterns = [
    [".....", ".....", ".....", ".....", "....."],
    ["N.AM.", "NNA..", ".....", ".A..N", "....."],
    [".....", ".....", "..A..", ".....", "....."],
    ["MANA.", "A.MA.", ".....", "NM.A.", "....."],
    ["AAMAN", "AAAMA", ".NA..", "AANMA", "A.A.."],
    ["AANA.", "AAAAA", "AAMA.", "AAAAM", ".AAN."],
    ["A.MNA", "MAN.A", "NAMNA", "M.A.A", "NM..."],
];
const statuses: Record<string, string> = { A: "Available", M: "Maybe", N: "No" };

const isoDay = (date: Date) => format(date, "yyyy-MM-dd");
const weekdayIndex = (date: Date) => (getDay(date) + 6) % 7;

function nthWeekday(month: Date, weekday: number, nth: number): string {
    const first = startOfMonth(month);
    return isoDay(addDays(first, (weekday - weekdayIndex(first) + 7) % 7 + (nth - 1) * 7));
}

export function sampleAvailability(month: Date): Availability[] {
    const first = startOfMonth(month);
    const length = addDays(startOfMonth(addMonths(first, 1)), -1).getDate();
    return Array.from({ length }, (_, index) => addDays(first, index)).flatMap((date, index) =>
        [...patterns[weekdayIndex(date)][Math.floor(index / 7)]].flatMap((letter, player) => letter === "." ? [] : [{
            group_id: sampleGroup.id,
            group_name: sampleGroup.name,
            user_name: names[player],
            user_id: `player-${player}`,
            date: isoDay(date),
            status: statuses[letter],
        }])
    );
}

function session(id: string, day: string, details: Partial<ConfirmedSession>, replies: Array<SessionRsvpStatus | null>): ConfirmedSession {
    return {
        id,
        group_id: sampleGroup.id,
        day,
        confirmed_by_user_id: "player-0",
        confirmed_at: `${day}T00:00:00Z`,
        start_time: "19:00",
        duration_minutes: 240,
        ...details,
        my_rsvp: replies[0] ?? null,
        rsvps: replies.flatMap((status, index) => status === null ? [] : [{
            user_id: `player-${index}`, display_name: names[index], status, responded_at: `${day}T00:00:00Z`,
        }]),
    };
}

export interface SampleMonth {
    month: Date;
    selectedDay: string;
    sessions: ConfirmedSession[];
    otherSessions: MyConfirmedSession[];
}

/** The sample always plays in the coming month, so none of its dates are in the past. */
export function sampleMonth(today: Date): SampleMonth {
    const month = startOfMonth(addMonths(today, 1));
    const saturday = (nth: number) => nthWeekday(month, 5, nth);
    return {
        month,
        selectedDay: saturday(2),
        sessions: [
            session("sample-1", saturday(2), { title: "The Glass Vault", notes: "Bring level 6 sheets. We pick up at the vault door." }, ["going", "going", "maybe", "going"]),
            session("sample-2", saturday(4), {}, [null, "going"]),
        ],
        otherSessions: [{
            ...session("other-1", saturday(3), { title: "Storm at the Lantern", start_time: "20:00", duration_minutes: 180 }, []),
            group_id: "other",
            group_name: "The Hollow Lighthouse",
        }],
    };
}

export function newSampleSession(day: string, details: Partial<ConfirmedSession>): ConfirmedSession {
    return session(`sample-${day}`, day, details, []);
}
