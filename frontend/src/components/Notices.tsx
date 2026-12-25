"use client";

import { useEffect, useEffectEvent } from "react";
import { X } from "lucide-react";

export interface Notice {
    message: string;
    tone?: "bad" | "info";
    action?: { label: string; run: () => void };
}

const SHOWN_FOR_MS = 6000;

/** Short messages at the bottom of the window, over the page, so nothing on it moves. */
export function Notices({ notices }: { notices: Array<{ notice: Notice | null; onClose: () => void }> }) {
    return (
        <div className="notices" aria-live="polite">
            {notices.map(({ notice, onClose }, index) => notice && <NoticeCard key={index} notice={notice} onClose={onClose} />)}
        </div>
    );
}

function NoticeCard({ notice, onClose }: { notice: Notice; onClose: () => void }) {
    const isProblem = notice.tone === "bad";
    const close = useEffectEvent(onClose);

    useEffect(() => {
        // Problems stay until someone deals with them.
        if (isProblem) return;
        const timer = window.setTimeout(() => close(), SHOWN_FOR_MS);
        return () => window.clearTimeout(timer);
    }, [isProblem, notice]);

    return (
        <div className="notice" data-tone={isProblem ? "bad" : "info"} role={isProblem ? "alert" : "status"}>
            <p>{notice.message}</p>
            {notice.action && <button type="button" onClick={notice.action.run} className="btn-text">{notice.action.label}</button>}
            <button type="button" onClick={onClose} aria-label="Dismiss message" className="btn-icon"><X size={17} aria-hidden="true" /></button>
        </div>
    );
}
