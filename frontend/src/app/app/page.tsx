"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { ArrowRight, CalendarDays, ChevronRight, Crown, Heart, KeyRound, Plus } from "lucide-react";

import { AppPage } from "@/components/AppShell";
import { ReplyChoices } from "@/components/Choices";
import { Modal } from "@/components/Modal";
import { Notices } from "@/components/Notices";
import { Scene } from "@/components/Scene";
import { SessionRow } from "@/components/SessionRow";
import { playerCount, roleLabel } from "@/lib/answers";
import { formatInviteCodeInput } from "@/lib/inviteCode";
import { groupSessionDayHref, upcomingConfirmedSessions } from "@/lib/mySchedule";
import { canEnterPlanner } from "@/lib/onboarding";
import { groupScene } from "@/lib/scenes";
import { longDay, sessionHours, sessionName, today, withOwnReply } from "@/lib/sessionDisplay";
import { useSessionReplies } from "@/lib/useSessionReplies";
import {
    createGroup,
    fetchMyConfirmedSessions,
    fetchMyGroups,
    fetchOnboardingStatus,
    GroupLimitError,
    joinGroupWithCode,
    type MyConfirmedSession,
    type MyGroup,
} from "@/services/api";

const MORE_SESSIONS_SHOWN = 3;

export default function AppDashboard() {
    const { getToken, isLoaded } = useAuth();
    const router = useRouter();
    const [groups, setGroups] = useState<MyGroup[]>([]);
    const [sessions, setSessions] = useState<MyConfirmedSession[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [openWindow, setOpenWindow] = useState<"create" | "join" | null>(null);

    const { reply, failure, clearFailure } = useSessionReplies((target, status) => {
        setSessions((all) => all.map((session) =>
            session.group_id === target.group_id && session.day === target.day ? withOwnReply(session, status) : session
        ));
    });

    useEffect(() => {
        let active = true;
        const loadGroups = async () => {
            if (!isLoaded) return;
            try {
                const token = await getToken();
                const onboarding = await fetchOnboardingStatus(token);
                if (!canEnterPlanner(onboarding)) {
                    router.replace("/onboarding?next=/app");
                    return;
                }
                const [myGroups, mySessions] = await Promise.all([
                    fetchMyGroups(token),
                    fetchMyConfirmedSessions(today(), "9999-12-31", token),
                ]);
                if (!active) return;
                setGroups(myGroups);
                setSessions(upcomingConfirmedSessions(mySessions, today()));
                setError(null);
                setIsLoading(false);
            } catch (failure) {
                if (!active) return;
                console.error("Failed to load user groups:", failure);
                setError("Your groups could not be loaded. Please refresh the page.");
                setIsLoading(false);
            }
        };
        void loadGroups();
        return () => { active = false; };
    }, [isLoaded, getToken, router]);

    const [nextSession, ...laterSessions] = sessions;
    const actions = <>
        <button type="button" onClick={() => setOpenWindow("join")} aria-haspopup="dialog" className="btn"><KeyRound size={17} aria-hidden="true" />Join with code</button>
        <button type="button" onClick={() => setOpenWindow("create")} aria-haspopup="dialog" className="btn btn-primary"><Plus size={18} aria-hidden="true" />Create group</button>
    </>;

    return (
        <AppPage active="groups">
            <div className="page-head">
                <h1>My groups</h1>
                {(isLoading || groups.length > 0) && <div className="page-head-actions">{actions}</div>}
            </div>

            {error ? <p role="alert" data-tone="bad" className="message">{error}</p> : isLoading ? <>
                <p role="status" className="sr-only">Loading your groups…</p>
                <div className="skeleton h-[330px]" />
                <div className="group-cards mt-8">{[1, 2, 3].map((card) => <div key={card} className="skeleton h-[240px]" />)}</div>
            </> : groups.length === 0 ? (
                <section className="next-session night">
                    <Scene name="camp" />
                    <h2>Start your first group</h2>
                    <p className="max-w-[440px]">Create a group for your party, or join one with the code its owner gave you.</p>
                    <div className="flex flex-wrap gap-2.5">{actions}</div>
                </section>
            ) : <>
                <section aria-label="Next session" className="next-session night">
                    <Scene name={groupScene(groups, nextSession?.group_id ?? groups[0].id).scene} />
                    <div className="kicker"><CalendarDays size={17} aria-hidden="true" />Next session</div>
                    {nextSession ? <>
                        <h2>{sessionName(nextSession)}</h2>
                        <strong>{nextSession.group_name}</strong>
                        <p>{[longDay(nextSession.day), sessionHours(nextSession), sessionHours(nextSession) && nextSession.group_timezone].filter(Boolean).join(" · ")}</p>
                        <h3>Are you coming?</h3>
                        <ReplyChoices value={nextSession.my_rsvp} label={`My reply to ${sessionName(nextSession)}`} onReply={(status) => reply(nextSession, status)} />
                        <Link href={groupSessionDayHref(nextSession)} className="btn-text">View session<ArrowRight size={16} aria-hidden="true" /></Link>
                    </> : <>
                        <h2>Nothing planned yet</h2>
                        <p className="max-w-[440px]">Open a group to mark your days and see which dates suit most players.</p>
                    </>}
                </section>

                {laterSessions.length > 0 && (
                    <section className="list-section">
                        <h2>Also coming up</h2>
                        <ul className="session-list">
                            {laterSessions.slice(0, MORE_SESSIONS_SHOWN).map((session) => (
                                <SessionRow key={session.id} session={session} href={groupSessionDayHref(session)} groupName={session.group_name} onReply={(status) => reply(session, status)} />
                            ))}
                        </ul>
                        {laterSessions.length > MORE_SESSIONS_SHOWN && <Link href="/schedule" className="btn-text mt-1">See all {sessions.length} sessions<ArrowRight size={16} aria-hidden="true" /></Link>}
                    </section>
                )}

                <section className="list-section">
                    <h2>Groups <small>{groups.length}</small></h2>
                    <div className="group-cards">
                        {groups.map((group) => <GroupCard key={group.id} group={group} groups={groups} />)}
                    </div>
                </section>
            </>}

            {openWindow === "create" && <CreateGroupDialog onClose={() => setOpenWindow(null)} />}
            {openWindow === "join" && <JoinGroupDialog onClose={() => setOpenWindow(null)} />}
            <Notices notices={[{ notice: failure, onClose: clearFailure }]} />
        </AppPage>
    );
}

function GroupCard({ group, groups }: { group: MyGroup; groups: MyGroup[] }) {
    const { scene, Icon } = groupScene(groups, group.id);
    return (
        <Link href={`/groups/${group.id}`} className="group-card">
            <div className="group-card-scene"><Scene name={scene} /></div>
            <div className="group-card-body">
                <span className="group-card-emblem"><Icon size={23} aria-hidden="true" /></span>
                <div>
                    <h3>{group.name}</h3>
                    <p>{playerCount(group.member_count)} · {group.timezone}</p>
                </div>
                <span className="group-card-role">{group.role === "owner" && <Crown size={13} aria-hidden="true" className="mr-1.5 inline" />}{roleLabel(group.role)}</span>
                <ChevronRight size={18} aria-hidden="true" />
            </div>
        </Link>
    );
}

function useGroupForm(send: () => Promise<{ id: string }>, fallback: string) {
    const router = useRouter();
    const [error, setError] = useState<string | null>(null);
    const [isAtLimit, setIsAtLimit] = useState(false);
    const [sending, setSending] = useState(false);
    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (sending) return;
        setSending(true);
        setError(null);
        setIsAtLimit(false);
        try {
            const group = await send();
            router.push(`/groups/${group.id}`);
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : fallback);
            setIsAtLimit(failure instanceof GroupLimitError);
            setSending(false);
        }
    };
    return { error, isAtLimit, sending, submit };
}

function CreateGroupDialog({ onClose }: { onClose: () => void }) {
    const { getToken } = useAuth();
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [nickname, setNickname] = useState("");
    const { error, isAtLimit, sending, submit } = useGroupForm(async () => {
        if (!name.trim()) throw new Error("A group name is required.");
        return createGroup({ name, description: description || undefined, nickname: nickname || undefined }, await getToken());
    }, "Could not create the group.");

    return (
        <Modal open title="Create a group" onClose={onClose} keepOnOutsideClick>
            <p className="text-muted">You will be its owner. You can invite your players next.</p>
            <form onSubmit={(event) => void submit(event)} className="grid gap-3">
                <label className="field">Group name<input autoFocus value={name} onChange={(event) => setName(event.target.value)} maxLength={120} className="input" /></label>
                <label className="field"><span>Description <small>(optional)</small></span><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} className="input" /></label>
                <label className="field"><span>Your name in this group <small>(optional)</small></span><input value={nickname} onChange={(event) => setNickname(event.target.value)} maxLength={120} className="input" /></label>
                {error && <p role="alert" data-tone="bad" className="message">{error}</p>}
                {isAtLimit && <Link href="/account" className="btn"><Heart size={17} aria-hidden="true" />Become a Supporter</Link>}
                <button disabled={sending} className="btn btn-primary">{sending ? "Creating…" : "Create group"}</button>
            </form>
        </Modal>
    );
}

function JoinGroupDialog({ onClose }: { onClose: () => void }) {
    const { getToken } = useAuth();
    const [code, setCode] = useState("");
    const [nickname, setNickname] = useState("");
    const { error, sending, submit } = useGroupForm(
        async () => joinGroupWithCode(code, nickname || undefined, await getToken()),
        "Could not join the group."
    );

    return (
        <Modal open title="Join a group" onClose={onClose} keepOnOutsideClick>
            <p className="text-muted">Ask the group&apos;s owner for the current join code.</p>
            <form onSubmit={(event) => void submit(event)} className="grid gap-3">
                <label className="field">Join code<input autoFocus value={code} onChange={(event) => setCode(formatInviteCodeInput(event.target.value))} placeholder="K7M4-PQ2X" maxLength={12} autoComplete="off" className="input font-mono uppercase tracking-widest" /></label>
                <label className="field"><span>Your name in this group <small>(optional)</small></span><input value={nickname} onChange={(event) => setNickname(event.target.value)} maxLength={120} className="input" /></label>
                {error && <p role="alert" data-tone="bad" className="message">{error}</p>}
                <button disabled={sending} className="btn btn-primary">{sending ? "Joining…" : "Join group"}</button>
            </form>
        </Modal>
    );
}
