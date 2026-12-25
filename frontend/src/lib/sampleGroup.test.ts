import { describe, expect, it } from "vitest";

import { rankBestDates } from "./bestDates";
import { sampleAvailability, sampleGroup, sampleMonth } from "./sampleGroup";

describe("home page sample group", () => {
    it("always has open dates to suggest, whatever day someone visits", () => {
        for (let offset = 0; offset < 400; offset += 1) {
            const visit = new Date(2026, 11, 25 + offset, 12);
            const { month, selectedDay, sessions, otherSessions } = sampleMonth(visit);
            const dates = rankBestDates(sampleAvailability(month), sampleGroup.members.length, "2026-12-25", new Set(sessions.map((session) => session.day)));
            const days = [...sessions, ...otherSessions].map((session) => session.day);

            expect(dates).toHaveLength(3);
            expect(sessions[0].day).toBe(selectedDay);
            expect(new Set([...days, ...dates.map((date) => date.day)]).size).toBeGreaterThanOrEqual(5);
            for (const day of days) {
                expect(new Date(`${day}T12:00:00`).getDay()).toBe(6);
                expect(day > visit.toISOString().slice(0, 10)).toBe(true);
            }
        }
    });
});
