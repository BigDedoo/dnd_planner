import { describe, expect, it, vi } from "vitest";

import type { Availability, GroupDetail } from "@/services/api";
import { AvailabilityQueue, type AvailabilityAnswer } from "./availabilityQueue";
import { nextAnswer, ownAnswer, withOwnAnswers } from "./ownAvailability";

/** A server that answers only when told to. */
function slowServer() {
    const calls: Array<{ day: string; answer: AvailabilityAnswer; succeed: () => Promise<void>; fail: () => Promise<void> }> = [];
    const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
    const save = vi.fn((day: string, answer: AvailabilityAnswer) => new Promise<void>((resolve, reject) => {
        calls.push({
            day,
            answer,
            succeed: () => { resolve(); return settle(); },
            fail: () => { reject(new Error("offline")); return settle(); },
        });
    }));
    const onFailed = vi.fn();
    const onBusyChange = vi.fn();
    return { calls, save, onFailed, onBusyChange, queue: new AvailabilityQueue({ save, onFailed, onBusyChange }) };
}

describe("saving availability", () => {
    it("keeps every day tapped while an earlier answer is still saving", async () => {
        const { calls, queue, onBusyChange } = slowServer();
        queue.set("2027-01-08", "Available", null);
        queue.set("2027-01-09", "Available", null);
        queue.set("2027-01-10", "Maybe", "Available");
        expect(calls.map(({ day }) => day)).toEqual(["2027-01-08"]);

        await calls[0].succeed();
        await calls[1].succeed();
        expect(queue.busy).toBe(true);
        await calls[2].succeed();
        expect(calls.map(({ day, answer }) => [day, answer])).toEqual([
            ["2027-01-08", "Available"], ["2027-01-09", "Available"], ["2027-01-10", "Maybe"],
        ]);
        expect(queue.busy).toBe(false);
        expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
    });

    it("sends only the latest answer when one day is tapped several times", async () => {
        const { calls, queue } = slowServer();
        queue.set("2027-01-08", "Available", null);
        queue.set("2027-01-08", "Maybe", "Available");
        queue.set("2027-01-08", "No", "Maybe");
        await calls[0].succeed();
        expect(calls.map(({ answer }) => answer)).toEqual(["Available", "No"]);
    });

    it("still saves a day that is changed back while its first change is being sent", async () => {
        const { calls, queue } = slowServer();
        queue.set("2027-01-08", "Available", null);
        queue.set("2027-01-08", null, "Available");
        await calls[0].succeed();
        expect(calls.map(({ answer }) => answer)).toEqual(["Available", null]);
    });

    it("restores only the day that failed, to its last saved answer, and saves the others", async () => {
        const { calls, queue, onFailed } = slowServer();
        queue.set("2027-01-08", "Available", "No");
        queue.set("2027-01-09", "Maybe", null);
        await calls[0].fail();
        expect(onFailed).toHaveBeenCalledExactlyOnceWith("2027-01-08", "Available", "No", expect.any(Error));
        await calls[1].succeed();
        expect(calls[1]).toMatchObject({ day: "2027-01-09", answer: "Maybe" });

        // The answer saved before a failure is the one that comes back.
        queue.set("2027-01-09", "No", "Maybe");
        await calls[2].fail();
        expect(onFailed).toHaveBeenLastCalledWith("2027-01-09", "No", "Maybe", expect.any(Error));
    });

    it("does not report a failure that a newer answer replaces", async () => {
        const { calls, queue, onFailed } = slowServer();
        queue.set("2027-01-08", "Available", null);
        queue.set("2027-01-08", "Maybe", "Available");
        await calls[0].fail();
        await calls[1].succeed();
        expect(onFailed).not.toHaveBeenCalled();
        expect(calls[1].answer).toBe("Maybe");
    });

    it("lists the answers that a calendar read may have missed", async () => {
        const { calls, queue } = slowServer();
        queue.set("2027-01-08", "Available", null);
        await calls[0].succeed();
        const mark = queue.mark();
        expect(queue.changedSince(mark)).toEqual([]);

        queue.set("2027-01-09", "Maybe", null);
        expect(queue.changedSince(queue.mark())).toEqual([["2027-01-09", "Maybe"]]);
        await calls[1].succeed();
        expect(queue.changedSince(mark)).toEqual([["2027-01-09", "Maybe"]]);
        expect(queue.changedSince(queue.mark())).toEqual([]);
    });
});

describe("own answers in the calendar", () => {
    const group = {
        id: "g", name: "Valdrake", current_user_id: "me",
        members: [{ id: "me", display_name: "Alex" }, { id: "other", display_name: "Robin" }],
    } as GroupDetail;
    const entry = (user_id: string, date: string, status: string): Availability =>
        ({ group_id: "g", group_name: "Valdrake", user_id, user_name: user_id === "me" ? "Alex" : "Robin", date, status });

    it("replaces and clears only the user's own answers on the given days", () => {
        const entries = [entry("me", "2027-01-08", "No"), entry("other", "2027-01-08", "Maybe"), entry("me", "2027-01-09", "Available"), entry("me", "2027-01-10", "Maybe")];
        const changed = withOwnAnswers(entries, group, [["2027-01-08", "Available"], ["2027-01-09", null]]);
        expect(["2027-01-08", "2027-01-09", "2027-01-10"].map((day) => ownAnswer(changed, group, day))).toEqual(["Available", null, "Maybe"]);
        expect(changed).toContainEqual(entry("other", "2027-01-08", "Maybe"));
        expect(changed).toHaveLength(3);
        expect(withOwnAnswers(entries, group, [])).toBe(entries);
    });

    it("cycles through the three answers and back to none", () => {
        expect(["Available", "Maybe", "No", null].map(nextAnswer)).toEqual(["Maybe", "No", null, "Available"]);
    });
});
