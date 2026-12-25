import type { Scene as SceneName } from "@/lib/scenes";

/** A landscape that fills its parent block. */
export function Scene({ name }: { name: SceneName }) {
    return <div className="scene" data-scene={name} aria-hidden="true" />;
}
