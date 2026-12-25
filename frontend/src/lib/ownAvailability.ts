import type { Availability, GroupDetail } from "@/services/api";
import type { AvailabilityAnswer } from "./availabilityQueue";

function currentMember(group: GroupDetail) {
    return group.members.find((member) => member.id === group.current_user_id);
}

function isOwnEntry(entry: Availability, group: GroupDetail): boolean {
    return entry.user_id === group.current_user_id || entry.user_name === currentMember(group)?.display_name;
}

export function ownAnswer(entries: Availability[], group: GroupDetail, day: string): AvailabilityAnswer {
    return entries.find((entry) => entry.date === day && isOwnEntry(entry, group))?.status ?? null;
}

/** The calendar with the user's own answers for some days replaced. */
export function withOwnAnswers(
    entries: Availability[],
    group: GroupDetail,
    answers: Array<[day: string, answer: AvailabilityAnswer]>
): Availability[] {
    if (answers.length === 0) return entries;
    const days = new Set(answers.map(([day]) => day));
    return [
        ...entries.filter((entry) => !(days.has(entry.date) && isOwnEntry(entry, group))),
        ...answers.flatMap(([day, answer]) => answer === null ? [] : [{
            group_id: group.id,
            group_name: group.name,
            user_name: currentMember(group)?.display_name || "Me",
            user_id: group.current_user_id,
            date: day,
            status: answer,
        }]),
    ];
}

/** The order the calendar button goes through. */
export function nextAnswer(answer: AvailabilityAnswer): AvailabilityAnswer {
    if (answer === "Available") return "Maybe";
    if (answer === "Maybe") return "No";
    if (answer === "No") return null;
    return "Available";
}
