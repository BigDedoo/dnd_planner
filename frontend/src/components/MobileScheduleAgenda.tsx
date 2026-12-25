import Link from "next/link";

import type { Availability, MyConfirmedSession } from "@/services/api";
import { longDay, sessionHours, sessionName } from "@/lib/sessionDisplay";
import {
    availabilityForConfirmedSession,
    availabilityLabel,
    groupSessionDayHref,
    isConfirmedSessionMismatch,
    rsvpLabel,
    sessionsForScheduleDay,
} from "@/lib/mySchedule";

/** On phones the calendar only shows how many sessions a day has. This lists them. */
export function MobileScheduleAgenda({ day, sessions, availability, currentUserId }: {
    day: string;
    sessions: MyConfirmedSession[];
    availability: Availability[];
    currentUserId: string | null;
}) {
    const selectedSessions = sessionsForScheduleDay(sessions, day);
    return <section aria-label="Selected day sessions" className="mt-4 border-t border-line pt-4 min-[571px]:hidden">
        <h3>{longDay(day)}</h3>
        {selectedSessions.length === 0 ? <p className="mt-2 text-muted">No sessions scheduled for this day.</p> :
            <div className="mt-3 grid gap-2">
                {selectedSessions.map(session => {
                    const status = availabilityForConfirmedSession(session, availability, currentUserId);
                    const hours = sessionHours(session);
                    return <Link key={session.id} href={groupSessionDayHref(session)} className="block min-w-0 rounded-lg border border-line bg-cell p-3 hover:border-accent">
                        <p className="break-words font-bold">{sessionName(session)}</p>
                        <p className="break-words text-sm text-accent">{session.group_name}</p>
                        {hours && <p className="text-sm text-muted">{hours}{session.group_timezone ? ` · ${session.group_timezone}` : ""}</p>}
                        <div className="mt-2 flex flex-wrap gap-2">
                            <span className="badge">RSVP: {rsvpLabel(session.my_rsvp)}</span>
                            <span className="badge">Availability: {availabilityLabel(status)}</span>
                            {isConfirmedSessionMismatch(status) && <span data-tone="bad" className="badge">Availability conflict</span>}
                        </div>
                    </Link>;
                })}
            </div>}
    </section>;
}
