import type { ReactNode } from "react";
import Link from "next/link";

import { ReplyChoices } from "@/components/Choices";
import { sessionHours, sessionName, shortDay } from "@/lib/sessionDisplay";
import type { ConfirmedSession, SessionRsvpStatus } from "@/services/api";

/** One session in a list: when, what, and my reply. */
export function SessionRow({ session, href, groupName, onReply, children }: {
    session: ConfirmedSession;
    href?: string;
    groupName?: string;
    onReply?: (reply: SessionRsvpStatus) => void;
    /** Shown under the session's name. */
    children?: ReactNode;
}) {
    const name = sessionName(session);
    const hours = sessionHours(session);
    const details = [groupName, hours ?? "Time to be decided", hours && session.group_timezone].filter(Boolean).join(" · ");

    return (
        <li className="session-row">
            <b><time dateTime={session.day}>{shortDay(session.day)}</time></b>
            <div className="min-w-0">
                <h3>{href ? <Link href={href}>{name}</Link> : name}</h3>
                <p>{details}</p>
                {children}
            </div>
            {onReply && <ReplyChoices value={session.my_rsvp} label={`My reply to ${name} on ${shortDay(session.day)}`} onReply={onReply} />}
        </li>
    );
}
