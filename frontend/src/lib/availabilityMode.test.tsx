import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AvailabilityModeChoices, AvailabilityModeControl } from "@/components/AvailabilityModeControl";
import { updateOwnAvailabilityMode } from "@/services/api";
import { availabilityModeChoices, confirmedAvailabilityModeChange } from "./availabilityMode";

afterEach(() => vi.unstubAllGlobals());

describe("group availability mode UX", () => {
    const render = (mode: "global" | "separate", error: string | null = null, updating = false) =>
        renderToStaticMarkup(createElement(AvailabilityModeChoices, { mode, updating, error, onSwitch: vi.fn() }));
    const renderButton = (mode: "global" | "separate") =>
        renderToStaticMarkup(createElement(AvailabilityModeControl, { mode, updating: false, error: null, onSwitch: vi.fn() }));

    it("names the current mode on a button that opens the choices", () => {
        expect(renderButton("global")).toContain('aria-label="Availability mode: Global"');
        expect(renderButton("separate")).toContain('aria-label="Availability mode: This group"');
        expect(renderButton("global")).toContain('aria-haspopup="dialog"');
    });

    it("explains both modes and marks the current one", () => {
        expect(availabilityModeChoices).toEqual([
            { value: "global", label: "Global" },
            { value: "separate", label: "This group only" },
        ]);
        const html = render("separate");
        expect(html).toContain('aria-label="Availability mode"');
        expect(html).toContain("shared with all your groups that use Global");
        expect(html).toContain("start as a copy of your Global answers");
        expect(html).toMatch(/aria-pressed="false"[^>]*>Global</);
        expect(html).toMatch(/aria-pressed="true"[^>]*>This group only</);
    });

    it("confirms only the first switch, cancels without mutation, and preserves API errors", async () => {
        const update = vi.fn().mockResolvedValue("separate");
        const cancel = vi.fn().mockReturnValue(false);
        expect(await confirmedAvailabilityModeChange("separate", "Underdark", false, cancel, update)).toBeNull();
        expect(update).not.toHaveBeenCalled();
        expect(cancel.mock.calls[0][0]).toContain("Your current Global availability will be copied to this group.");
        expect(await confirmedAvailabilityModeChange("separate", "Underdark", false, () => true, update)).toBe("separate");
        expect(update).toHaveBeenCalledOnce();
        const shouldNotConfirm = vi.fn();
        expect(await confirmedAvailabilityModeChange("global", "Underdark", true, shouldNotConfirm, vi.fn().mockResolvedValue("global"))).toBe("global");
        expect(await confirmedAvailabilityModeChange("separate", "Underdark", true, shouldNotConfirm, update)).toBe("separate");
        expect(shouldNotConfirm).not.toHaveBeenCalled();
        const failure = vi.fn().mockRejectedValue(new Error("temporarily disabled"));
        await expect(confirmedAvailabilityModeChange("global", "Underdark", true, shouldNotConfirm, failure)).rejects.toThrow("temporarily disabled");
        expect(render("separate", "temporarily disabled")).toContain('role="alert"');
    });

    it("disables switching while an availability change is in progress", () => {
        expect(render("global", null, true)).toContain("disabled");
    });

    it("uses the authenticated personal mode endpoint and preserves mutation errors", async () => {
        const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ availability_mode: "separate" }), { status: 200 }))
            .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "Availability mutations are temporarily disabled" }), { status: 503 }));
        vi.stubGlobal("fetch", fetcher);
        expect(await updateOwnAvailabilityMode("group-id", "separate", "token")).toEqual({ availability_mode: "separate" });
        expect(fetcher.mock.calls[0][0]).toBe("/api/groups/group-id/me/availability-mode");
        expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ availability_mode: "separate" });
        await expect(updateOwnAvailabilityMode("group-id", "global", "token")).rejects.toThrow("temporarily disabled");
    });
});
