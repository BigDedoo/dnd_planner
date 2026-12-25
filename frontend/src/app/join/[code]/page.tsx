"use client";

import { canEnterPlanner } from "@/lib/onboarding";

import { FormEvent, use, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Show, SignInButton, SignUpButton, UserButton, useAuth } from "@clerk/nextjs";
import { ArrowRight } from "lucide-react";

import { CenteredCard, CenteredPage } from "@/components/CenteredPage";
import { InviteJoinForm, InviteUnavailable } from "@/components/DirectInvitePanels";
import { directInvitePath, joinAndOpenInvitedGroup } from "@/lib/directInvite";
import { formatInviteCodeInput } from "@/lib/inviteCode";
import { fetchOnboardingStatus, joinGroupWithCode, previewGroupInvite } from "@/services/api";

export default function DirectInvitePage({ params }: { params: Promise<{ code: string }> }) {
    const { code } = use(params);
    return <DirectInviteContent code={code} />;
}

function DirectInviteContent({ code }: { code: string }) {
    const { getToken, isLoaded, isSignedIn } = useAuth();
    const router = useRouter();
    const inviteCode = useMemo(() => formatInviteCodeInput(code), [code]);
    const invitePath = useMemo(() => directInvitePath(inviteCode), [inviteCode]);
    const [groupName, setGroupName] = useState<string | null>(null);
    const [nickname, setNickname] = useState("");
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [joinError, setJoinError] = useState<string | null>(null);
    const [isChecking, setIsChecking] = useState(false);
    const [isJoining, setIsJoining] = useState(false);
    const joiningRef = useRef(false);
    const redirectedRef = useRef(false);

    useEffect(() => {
        if (!isLoaded || !isSignedIn) return;
        let active = true;
        const prepareInvite = async () => {
            try {
                setIsChecking(true);
                setPreviewError(null);
                const token = await getToken();
                const onboarding = await fetchOnboardingStatus(token);
                if (!active) return;
                if (!canEnterPlanner(onboarding)) {
                    router.replace(`/onboarding?next=${encodeURIComponent(invitePath)}`);
                    return;
                }
                const invite = await previewGroupInvite(inviteCode, token);
                if (active) setGroupName(invite.group_name);
            } catch (err) {
                if (active) {
                    setGroupName(null);
                    setPreviewError(err instanceof Error ? err.message : "This invite is unavailable.");
                }
            } finally {
                if (active) setIsChecking(false);
            }
        };
        void prepareInvite();
        return () => { active = false; };
    }, [getToken, inviteCode, invitePath, isLoaded, isSignedIn, router]);

    const handleJoin = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (joiningRef.current || redirectedRef.current) return;
        joiningRef.current = true;
        try {
            setIsJoining(true);
            setJoinError(null);
            await joinAndOpenInvitedGroup(inviteCode, nickname || undefined, getToken, joinGroupWithCode, (path) => router.replace(path));
            redirectedRef.current = true;
        } catch (err) {
            const message = err instanceof Error ? err.message : "Could not join this group.";
            if (message === "Invite code is invalid or has been revoked") setPreviewError(message);
            else setJoinError(message);
        } finally {
            joiningRef.current = false;
            if (!redirectedRef.current) setIsJoining(false);
        }
    };

    return (
        <CenteredPage headerTools={<Show when="signed-in"><span className="account-slot"><UserButton /></span></Show>}>
            <CenteredCard kicker="Group invitation" title="Join a campaign" intro="You’ve been invited to plan the next session with a group.">
                {!isLoaded ? (
                    <LoadingInvite />
                ) : !isSignedIn ? <>
                    <p className="text-muted">Sign in or create an account to view this invitation and join the group.</p>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                        <SignUpButton mode="modal" forceRedirectUrl={invitePath}>
                            <button type="button" className="btn btn-primary">Create account<ArrowRight size={16} aria-hidden="true" /></button>
                        </SignUpButton>
                        <SignInButton mode="modal" forceRedirectUrl={invitePath}>
                            <button type="button" className="btn">Sign in</button>
                        </SignInButton>
                    </div>
                </> : isChecking ? (
                    <LoadingInvite />
                ) : previewError ? (
                    <InviteUnavailable message={previewError} />
                ) : groupName ? (
                    <InviteJoinForm groupName={groupName} nickname={nickname} joining={isJoining} error={joinError} onNicknameChange={setNickname} onSubmit={handleJoin} />
                ) : null}
            </CenteredCard>
        </CenteredPage>
    );
}

function LoadingInvite() {
    return <p role="status" className="text-muted">Checking your invitation…</p>;
}
