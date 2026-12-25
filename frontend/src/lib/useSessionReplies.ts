"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";

import type { Notice } from "@/components/Notices";
import { updateOwnSessionRsvp, type ConfirmedSession, type SessionRsvpStatus } from "@/services/api";
import { sessionName, shortDay } from "./sessionDisplay";
import { useAnswerQueue } from "./useAnswerQueue";

type SessionKey = Pick<ConfirmedSession, "group_id" | "day">;

const keyOf = (session: SessionKey) => `${session.group_id}/${session.day}`;

/**
 * Shows a reply straight away and saves it in the background. `show` puts a
 * reply on screen; it is called again with the old reply when saving fails.
 */
export function useSessionReplies(show: (session: SessionKey, reply: SessionRsvpStatus | null) => void) {
    const { getToken } = useAuth();
    const [failure, setFailure] = useState<Notice | null>(null);
    const [names, setNames] = useState<Record<string, string>>({});

    const { queue } = useAnswerQueue(
        async (key, reply) => {
            const [groupId, day] = key.split("/");
            await updateOwnSessionRsvp(groupId, day, reply as SessionRsvpStatus, await getToken());
        },
        (key, _refused, restored, error) => {
            console.error("Failed to save the reply:", error);
            const [group_id, day] = key.split("/");
            show({ group_id, day }, restored as SessionRsvpStatus | null);
            setFailure({
                tone: "bad",
                message: `Your reply to ${names[key]} on ${shortDay(day)} was not saved. Please try again.`,
            });
        },
    );

    const reply = (session: ConfirmedSession, status: SessionRsvpStatus) => {
        const current = session.my_rsvp ?? null;
        if (status === current) return;
        const key = keyOf(session);
        setFailure(null);
        setNames((known) => ({ ...known, [key]: sessionName(session) }));
        show(session, status);
        queue.set(key, status, current);
    };

    return { reply, failure, clearFailure: () => setFailure(null) };
}
