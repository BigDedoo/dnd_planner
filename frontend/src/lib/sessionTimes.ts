const MINUTES_PER_DAY = 24 * 60;
/** The server refuses anything shorter. */
export const MIN_SESSION_MINUTES = 15;

export function timeToMinutes(value: string): number | null {
    const [hours, minutes] = value.split(":").map(Number);
    if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
        return null;
    }
    return hours * 60 + minutes;
}

export function addMinutesToTime(value: string, duration: number): string {
    const startMinutes = timeToMinutes(value);
    if (startMinutes === null || !Number.isFinite(duration)) return "23:00";
    const endMinutes = (startMinutes + duration) % MINUTES_PER_DAY;
    return `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`;
}

/** True when the end time falls on the day after the session starts. */
export function endsNextDay(start: string, end: string): boolean {
    const startMinutes = timeToMinutes(start);
    const endMinutes = timeToMinutes(end);
    return startMinutes !== null && endMinutes !== null && endMinutes < startMinutes;
}

/** An end time earlier than the start time means the session runs past midnight. */
export function sessionDuration(start: string, end: string): { minutes: number } | { error: string } {
    const startMinutes = timeToMinutes(start);
    const endMinutes = timeToMinutes(end);
    if (startMinutes === null || endMinutes === null) return { error: "Enter a start time and an end time." };
    if (startMinutes === endMinutes) return { error: "The end time must be different from the start time." };
    const minutes = (endMinutes - startMinutes + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    if (minutes < MIN_SESSION_MINUTES) return { error: `A session lasts at least ${MIN_SESSION_MINUTES} minutes.` };
    return { minutes };
}
