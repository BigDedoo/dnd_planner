"use client";

import { useEffect, useState } from "react";

import { AvailabilityQueue, type AvailabilityQueueOptions } from "./availabilityQueue";

type Handlers = Pick<AvailabilityQueueOptions, "save" | "onFailed">;

function createQueue(first: Handlers, onBusyChange: (busy: boolean) => void) {
    let handlers = first;
    const queue = new AvailabilityQueue({
        save: (key, answer) => handlers.save(key, answer),
        onFailed: (...failure) => handlers.onFailed(...failure),
        onBusyChange,
    });
    return { queue, setHandlers: (next: Handlers) => { handlers = next; } };
}

/** One queue for the life of the page. It always calls the latest `save` and `onFailed`. */
export function useAnswerQueue(save: Handlers["save"], onFailed: Handlers["onFailed"]) {
    const [busy, setBusy] = useState(false);
    const [{ queue, setHandlers }] = useState(() => createQueue({ save, onFailed }, setBusy));

    useEffect(() => setHandlers({ save, onFailed }));

    useEffect(() => {
        if (!busy) return;
        // Answers are sent one after the other, so closing the page now could lose some.
        const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", warnBeforeLeaving);
        return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
    }, [busy]);

    return { queue, busy };
}
