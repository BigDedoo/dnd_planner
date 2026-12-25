import { afterEach, describe, expect, it, vi } from "vitest";

import { themeScript, toggleTheme } from "./theme";

function fakeBrowser(stored?: string) {
    const classes = new Set<string>();
    const storage = new Map<string, string>(stored ? [["theme-choice", stored]] : []);
    vi.stubGlobal("document", { documentElement: { classList: {
        add: (name: string) => classes.add(name),
        toggle: (name: string) => classes.delete(name) ? false : Boolean(classes.add(name)),
    } } });
    const localStorage = { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) };
    vi.stubGlobal("localStorage", localStorage);
    vi.stubGlobal("window", { localStorage });
    return { classes, storage };
}

afterEach(() => vi.unstubAllGlobals());

describe("theme", () => {
    const load = () => new Function(themeScript)();

    it("starts dark and applies a stored light choice before the page shows", () => {
        const first = fakeBrowser();
        load();
        expect(first.classes.has("light")).toBe(false);
        expect(first.storage.size).toBe(0);
        const returning = fakeBrowser("light");
        load();
        expect(returning.classes.has("light")).toBe(true);
    });

    it("switches both ways and remembers the choice", () => {
        const { classes, storage } = fakeBrowser();
        toggleTheme();
        expect([classes.has("light"), storage.get("theme-choice")]).toEqual([true, "light"]);
        toggleTheme();
        expect([classes.has("light"), storage.get("theme-choice")]).toEqual([false, "dark"]);
    });
});
