import { createLucideIcon, Flame, Tent, type LucideIcon } from "lucide-react";

export type Scene = "castle" | "lighthouse" | "camp";

const Lighthouse = createLucideIcon("lighthouse", [
    ["path", { d: "m7 21 2-12h6l2 12M6 9h12M9 9V5h6v4M7 5l5-3 5 3M5 21h14M9 16l6-3", key: "lighthouse" }],
]);

const scenes: Array<{ scene: Scene; Icon: LucideIcon }> = [
    { scene: "castle", Icon: Flame },
    { scene: "lighthouse", Icon: Lighthouse },
    { scene: "camp", Icon: Tent },
];

/** Neighbouring groups in the user's list get different landscapes, and a group keeps its own on every page. */
export function groupScene(groups: Array<{ id: string }>, groupId: string) {
    const position = groups.findIndex((group) => group.id === groupId);
    return scenes[Math.max(0, position) % scenes.length];
}
