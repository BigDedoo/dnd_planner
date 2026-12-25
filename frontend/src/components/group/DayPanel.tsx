import type { ReactNode, Ref } from "react";
import { CalendarDays, Clock3, Crown, ExternalLink, Pencil, Plus } from "lucide-react";

import { AvailabilityChoices, ReplyChoices } from "@/components/Choices";
import { answerLabel, answerTone, dayCounts, memberAnswer, replyLabel, replyTone } from "@/lib/answers";
import type { AvailabilityAnswer } from "@/lib/availabilityQueue";
import { ownAnswer } from "@/lib/ownAvailability";
import { longDay, sessionHours, sessionName } from "@/lib/sessionDisplay";
import type { Availability, ConfirmedSession, GroupDetail, MyConfirmedSession, SessionRsvpStatus } from "@/services/api";

export function DayPanel({
    panelRef, sessionId, day, group, availability, session, otherSessions, canManage, answersLocked = false,
    modeControl, membersButton, sessionActions, onAnswer, onReply, onEditSession, onBackToCalendar,
}: {
    panelRef?: Ref<HTMLElement>;
    sessionId?: string;
    day: string;
    group: GroupDetail;
    availability: Availability[];
    session?: ConfirmedSession;
    otherSessions: MyConfirmedSession[];
    canManage: boolean;
    answersLocked?: boolean;
    modeControl?: ReactNode;
    membersButton?: ReactNode;
    sessionActions?: ReactNode;
    onAnswer: (answer: AvailabilityAnswer) => void;
    onReply: (reply: SessionRsvpStatus) => void;
    onEditSession: () => void;
    onBackToCalendar: () => void;
}) {
    const counts = dayCounts(availability, day);
    const hours = session && sessionHours(session);

    return (
        <article ref={panelRef} tabIndex={-1} aria-label={`Details for ${longDay(day)}`} className="panel day-panel">
            <div className="day-title">
                <h2>{longDay(day)}</h2>
                <button type="button" onClick={onBackToCalendar} className="btn-text phone-only shrink-0"><CalendarDays size={17} aria-hidden="true" />Change date</button>
            </div>

            <div className="day-mine">
                <div className="split-row"><h3>My availability</h3>{modeControl}</div>
                <AvailabilityChoices value={ownAnswer(availability, group, day)} disabled={answersLocked} onChange={onAnswer} />
            </div>

            <section id={sessionId} aria-label="Session" className="day-event-card">
                {session ? <>
                    <h2>{sessionName(session)}</h2>
                    <div className="time-line"><Clock3 size={16} aria-hidden="true" />{hours ? `${hours} · ${group.timezone}` : "Time to be decided"}</div>
                    {session.notes && <p>{session.notes}</p>}
                </> : <>
                    <h2>No session scheduled</h2>
                    <p className="mt-2">{counts.available} of {group.members.length} available{counts.maybe > 0 && ` · ${counts.maybe} maybe`}</p>
                </>}
                {otherSessions.map((other) => (
                    <p key={other.id} className="mt-1"><ExternalLink size={15} aria-hidden="true" className="mr-1.5 inline" />Also that day: {other.group_name}{sessionHours(other) && ` · ${sessionHours(other)}`}</p>
                ))}
                <div className="actions mt-1.5">
                    {canManage && (session
                        ? <button type="button" onClick={onEditSession} aria-haspopup="dialog" className="btn-text"><Pencil size={16} aria-hidden="true" />Edit session</button>
                        : <button type="button" onClick={onEditSession} aria-haspopup="dialog" className="btn btn-primary"><Plus size={18} aria-hidden="true" />Schedule session</button>)}
                    {session && sessionActions}
                </div>
                {!session && !canManage && <p className="mt-1 text-sm">The owner or an organizer can schedule a session.</p>}
                {session && <div className="day-reply">
                    <h3>Are you coming?</h3>
                    <ReplyChoices value={session.my_rsvp} onReply={onReply} />
                </div>}
            </section>

            <section aria-label="Players" className="day-players">
                <div className="split-row"><h2>Players</h2>{membersButton}</div>
                <table className="players">
                    <thead><tr><th scope="col">Player</th><th scope="col">Availability</th>{session && <th scope="col">Reply</th>}</tr></thead>
                    <tbody>
                        {group.members.map((member, index) => {
                            const answer = memberAnswer(availability, member, day);
                            const reply = session?.rsvps?.find((rsvp) => rsvp.user_id === member.id)?.status;
                            return (
                                <tr key={member.id}>
                                    <th scope="row"><div>
                                        <Avatar name={member.display_name} index={index} />
                                        <span>
                                            {member.display_name}{member.id === group.current_user_id && " (you)"}
                                            {member.role === "owner" && <><Crown size={13} aria-hidden="true" className="ml-1.5 inline text-accent" /><span className="sr-only"> Owner</span></>}
                                        </span>
                                    </div></th>
                                    <td data-tone={answerTone(answer)}>{answerLabel(answer)}</td>
                                    {session && <td data-tone={replyTone(reply)}>{replyLabel(reply)}</td>}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </section>
        </article>
    );
}

export function Avatar({ name, index }: { name: string; index: number }) {
    return <span aria-hidden="true" data-color={index % 5} className="avatar">{[...name][0]?.toUpperCase()}</span>;
}
