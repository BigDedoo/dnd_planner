"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";

import { directInviteUrl } from "@/lib/directInvite";
import {
    confirmedInviteMutation,
    copyInviteText,
    inviteCreatedLabel,
    inviteUseCountLabel,
    shareInviteLink,
} from "@/lib/invitePresentation";
import {
    fetchGroupInviteStatus,
    generateGroupInvite,
    revokeGroupInvite,
    type GroupInviteStatus,
} from "@/services/api";

interface OwnerInviteCardViewProps {
    status: GroupInviteStatus | null;
    code: string | null;
    url: string | null;
    loading: boolean;
    updating: boolean;
    canShare: boolean;
    error: string | null;
    notice: string | null;
    onGenerate: () => void;
    onRevoke: () => void;
    onCopyLink: () => void;
    onCopyCode: () => void;
    onShare: () => void;
    onRetry: () => void;
}

export function OwnerInviteCardView({
    status, code, url, loading, updating, canShare, error, notice,
    onGenerate, onRevoke, onCopyLink, onCopyCode, onShare, onRetry,
}: OwnerInviteCardViewProps) {
    const active = status?.active === true;
    return <div className="grid min-w-0 gap-3">
        {loading ? <p className="text-muted">Checking invite status…</p> : status ? <>
            {active ? <>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span data-tone="good" className="badge">Active</span>
                    <span>{inviteUseCountLabel(status.use_count ?? 0)}</span>
                    {status.created_at && <span className="hint">{inviteCreatedLabel(status.created_at)}</span>}
                </div>
                {code ? <>
                    <label className="field">Join code
                        <input aria-label="Invite code" readOnly value={code} onFocus={(event) => event.currentTarget.select()} className="input invite-value font-mono font-bold tracking-widest" />
                    </label>
                    {url && <label className="field"><span>Invite link <small>(select it to copy it yourself)</small></span>
                        <input aria-label="Invite link to copy manually" readOnly value={url} onFocus={(event) => event.currentTarget.select()} className="input invite-value" />
                    </label>}
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={onCopyLink} disabled={!url} className="btn btn-primary">Copy link</button>
                        <button type="button" onClick={onCopyCode} className="btn">Copy code</button>
                        {canShare && url && <button type="button" onClick={onShare} className="btn">Share</button>}
                    </div>
                </> : <p className="text-muted">This invite is still valid, but its code is not stored in a recoverable form. If you no longer have the link, replace it with a new one.</p>}
                <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                    <button type="button" onClick={onGenerate} disabled={updating} className="btn">Replace invite</button>
                    <button type="button" onClick={onRevoke} disabled={updating} className="btn btn-danger">Revoke invite</button>
                </div>
            </> : <>
                <p className="text-muted">Create a link that anyone in your party can use to join this group.</p>
                <button type="button" onClick={onGenerate} disabled={updating} className="btn btn-primary">Create invite link</button>
            </>}
        </> : <button type="button" onClick={onRetry} className="btn">Retry status</button>}
        {notice && <p role="status" aria-live="polite" data-tone="good" className="message">{notice}</p>}
        {error && <p role="alert" data-tone="bad" className="message">{error}</p>}
    </div>;
}

export function OwnerInviteCard({ groupId, groupName }: { groupId: string; groupName: string }) {
    const { getToken } = useAuth();
    const [status, setStatus] = useState<GroupInviteStatus | null>(null);
    const [code, setCode] = useState<string | null>(null);
    const [origin, setOrigin] = useState<string | null>(null);
    const [canShare, setCanShare] = useState(false);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [retryKey, setRetryKey] = useState(0);
    const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const updatingRef = useRef(false);
    const url = code && origin ? directInviteUrl(origin, code) : null;

    useEffect(() => {
        setOrigin(window.location.origin);
        setCanShare(typeof navigator.share === "function");
        return () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); };
    }, []);

    useEffect(() => {
        let active = true;
        const load = async () => {
            setLoading(true);
            setError(null);
            try {
                const token = await getToken();
                const next = await fetchGroupInviteStatus(groupId, token);
                if (active) setStatus(next);
            } catch (err) {
                if (active) setError(err instanceof Error ? err.message : "Could not load invite status.");
            } finally {
                if (active) setLoading(false);
            }
        };
        void load();
        return () => { active = false; };
    }, [getToken, groupId, retryKey]);

    const showNotice = (message: string) => {
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
        setNotice(message);
        noticeTimer.current = setTimeout(() => setNotice(null), 3000);
    };

    const handleGenerate = async () => {
        if (!status || updatingRef.current) return;
        updatingRef.current = true;
        setUpdating(true);
        setError(null);
        setNotice(null);
        try {
            const generate = async () => generateGroupInvite(groupId, await getToken());
            const invite = status.active
                ? await confirmedInviteMutation("replace", (message) => window.confirm(message), generate)
                : await generate();
            if (!invite) return;
            setCode(invite.code);
            setStatus({ active: true, created_at: invite.created_at, use_count: invite.use_count });
            showNotice(status.active ? "Invite replaced. The previous link no longer works." : "Invite link created.");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not create the invite link.");
        } finally {
            updatingRef.current = false;
            setUpdating(false);
        }
    };

    const handleRevoke = async () => {
        if (!status?.active || updatingRef.current) return;
        updatingRef.current = true;
        setUpdating(true);
        setError(null);
        setNotice(null);
        try {
            const revoked = await confirmedInviteMutation("revoke", (message) => window.confirm(message), async () => {
                await revokeGroupInvite(groupId, await getToken());
                return true;
            });
            if (!revoked) return;
            setCode(null);
            setStatus({ active: false, created_at: null, use_count: null });
            showNotice("Invite revoked. The link no longer works.");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not revoke the invite.");
        } finally {
            updatingRef.current = false;
            setUpdating(false);
        }
    };

    const handleCopy = async (value: string | null, kind: "link" | "code") => {
        if (!value) return;
        setError(null);
        try {
            await copyInviteText(value, navigator.clipboard);
            showNotice(kind === "link" ? "Link copied" : "Code copied");
        } catch {
            setNotice(null);
            setError(kind === "link"
                ? "Copy failed. Select the invite link above and copy it manually."
                : "Copy failed. Select the code above and copy it manually.");
        }
    };

    const handleShare = async () => {
        if (!url || typeof navigator.share !== "function") return;
        setError(null);
        try {
            const result = await shareInviteLink(url, groupName, navigator.share.bind(navigator));
            if (result === "shared") showNotice("Invite shared");
        } catch {
            setError("Could not share this invite. Use Copy link or select the link above.");
        }
    };

    return <OwnerInviteCardView
        status={status} code={code} url={url} loading={loading} updating={updating}
        canShare={canShare} error={error} notice={notice}
        onGenerate={() => void handleGenerate()} onRevoke={() => void handleRevoke()}
        onCopyLink={() => void handleCopy(url, "link")}
        onCopyCode={() => void handleCopy(code, "code")}
        onShare={() => void handleShare()}
        onRetry={() => setRetryKey((value) => value + 1)}
    />;
}
