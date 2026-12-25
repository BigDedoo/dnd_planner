import type { Availability, GroupMember, GroupRole, SessionRsvpStatus } from "@/services/api";
import type { AvailabilityAnswer } from "./availabilityQueue";

export type Tone = "good" | "warn" | "bad" | "none";

export function answerTone(answer: AvailabilityAnswer): Tone {
    if (answer === "Available") return "good";
    if (answer === "Maybe") return "warn";
    if (answer === "No") return "bad";
    return "none";
}

export function answerLabel(answer: AvailabilityAnswer): string {
    if (answer === "Available") return "Available";
    if (answer === "Maybe") return "Maybe";
    if (answer === "No") return "Unavailable";
    return "No answer";
}

export function replyTone(reply: SessionRsvpStatus | null | undefined): Tone {
    if (reply === "going") return "good";
    if (reply === "maybe") return "warn";
    if (reply === "declined") return "bad";
    return "none";
}

export function replyLabel(reply: SessionRsvpStatus | null | undefined): string {
    if (reply === "going") return "Going";
    if (reply === "maybe") return "Maybe";
    if (reply === "declined") return "Declined";
    return "No reply";
}

export function roleLabel(role: GroupRole): string {
    return role === "owner" ? "Owner" : role === "organizer" ? "Organizer" : "Member";
}

export function playerCount(count: number): string {
    return `${count} ${count === 1 ? "player" : "players"}`;
}

export interface DayCounts {
    available: number;
    maybe: number;
}

export function dayCounts(entries: Availability[], day: string): DayCounts {
    const answers = entries.filter((entry) => entry.date === day);
    return {
        available: answers.filter((entry) => entry.status === "Available").length,
        maybe: answers.filter((entry) => entry.status === "Maybe").length,
    };
}

/** How full a day is, from 1 (few people) to 5 (everyone or nearly), or null when nobody is available. */
export function availabilityLevel(available: number, memberCount: number): number | null {
    if (available <= 0 || memberCount <= 0) return null;
    return Math.min(5, Math.ceil((available * 5) / memberCount));
}

export function memberAnswer(entries: Availability[], member: GroupMember, day: string): AvailabilityAnswer {
    return entries.find((entry) => entry.date === day && entry.user_id === member.id)?.status ?? null;
}
