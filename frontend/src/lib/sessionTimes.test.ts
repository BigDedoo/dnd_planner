import { describe, expect, it } from "vitest";

import { addMinutesToTime, endsNextDay, sessionDuration } from "./sessionTimes";

describe("session times", () => {
    it.each([
        ["19:00", "23:00", 240, false],
        ["20:00", "00:00", 240, true],
        ["20:00", "00:30", 270, true],
        ["22:15", "03:00", 285, true],
    ])("%s to %s lasts %i minutes", (start, end, minutes, nextDay) => {
        expect(sessionDuration(start, end)).toEqual({ minutes });
        expect(endsNextDay(start, end)).toBe(nextDay);
        // The form shows a saved session's end time from its duration.
        expect(addMinutesToTime(start, minutes)).toBe(end);
    });

    it("explains times that cannot be a session", () => {
        expect(sessionDuration("19:00", "19:00")).toEqual({ error: "The end time must be different from the start time." });
        expect(sessionDuration("19:00", "19:10")).toEqual({ error: "A session lasts at least 15 minutes." });
        expect(sessionDuration("", "23:00")).toEqual({ error: "Enter a start time and an end time." });
        expect(sessionDuration("19:00", "24:00")).toEqual({ error: "Enter a start time and an end time." });
    });
});
