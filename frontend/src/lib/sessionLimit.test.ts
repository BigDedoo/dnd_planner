import { afterEach, describe, expect, it, vi } from "vitest";

import {
    TooManyChangesError,
    cancelGroupSession,
    confirmGroupSession,
    updateGroupSession,
} from "@/services/api";

const respond = (status: number, body: unknown) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

const changes: [string, () => Promise<unknown>][] = [
    ["scheduling", () => confirmGroupSession("group", "2026-10-06", { title: "Dragon hunt" }, "token")],
    ["editing", () => updateGroupSession("group", "2026-10-06", { title: "Dragon hunt" }, "token")],
    ["cancelling", () => cancelGroupSession("group", "2026-10-06", "token")],
];

describe("session change limit", () => {
    afterEach(() => vi.unstubAllGlobals());

    it.each(changes)("tells the limit apart from other failures when %s", async (_name, change) => {
        respond(429, { detail: "Too many session changes in the past hour. Please try again later." });
        const limited = await change().catch((error: unknown) => error);
        expect(limited).toBeInstanceOf(TooManyChangesError);
        expect((limited as Error).message).toBe("Too many session changes in the past hour. Please try again later.");

        respond(503, { detail: "Temporarily disabled" });
        const failed = await change().catch((error: unknown) => error);
        expect(failed).toBeInstanceOf(Error);
        expect(failed).not.toBeInstanceOf(TooManyChangesError);
    });
});
