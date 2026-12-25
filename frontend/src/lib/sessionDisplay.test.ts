import { afterEach, describe, expect, it, vi } from "vitest";

import type { ConfirmedSession } from "@/services/api";
import { longDay, sessionHours, sessionName, shortDay, withOwnReply } from "./sessionDisplay";

afterEach(() => vi.useRealTimers());

describe("how sessions are written", () => {
    it("gives sessions without a title the same name everywhere", () => {
        expect(sessionName({ title: "The Glass Vault" })).toBe("The Glass Vault");
        expect(sessionName({ title: "  " })).toBe("Group session");
        expect(sessionName({ title: null })).toBe("Group session");
    });

    it("shows start and end, and says when the end is after midnight", () => {
        expect(sessionHours({ start_time: "19:00:00", duration_minutes: 240 })).toBe("19:00 – 23:00");
        expect(sessionHours({ start_time: "20:00", duration_minutes: 270 })).toBe("20:00 – 00:30 (next day)");
        expect(sessionHours({ start_time: "18:00" })).toBe("18:00");
        expect(sessionHours({ start_time: null })).toBeNull();
    });

    it("adds the year only when it is not this year", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-12-25T12:00:00"));
        expect(longDay("2026-12-26")).toBe("Saturday 26 December");
        expect(shortDay("2027-01-09")).toBe("Sat 9 Jan 2027");
    });

    it("replaces only the user's own reply", () => {
        const robin = { user_id: "robin", display_name: "Robin", status: "maybe" as const, responded_at: "" };
        const session: ConfirmedSession = {
            id: "s", group_id: "g", day: "2027-01-09", confirmed_by_user_id: "robin", confirmed_at: "", my_rsvp: null, rsvps: [robin],
        };
        const me = { id: "alex", display_name: "Alex" };
        const replied = withOwnReply(session, "going", me);
        expect(replied.my_rsvp).toBe("going");
        expect(replied.rsvps?.map((rsvp) => [rsvp.user_id, rsvp.status])).toEqual([["robin", "maybe"], ["alex", "going"]]);
        expect(withOwnReply(replied, "declined", me).rsvps).toHaveLength(2);
        expect(withOwnReply(replied, null, me)).toMatchObject({ my_rsvp: null, rsvps: [robin] });
    });
});
