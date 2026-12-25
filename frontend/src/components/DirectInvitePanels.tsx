import type { FormEventHandler } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, UsersRound } from "lucide-react";

import { invitePreviewErrorCopy } from "@/lib/directInvite";

export function InviteJoinForm({ groupName, nickname, joining, error, onNicknameChange, onSubmit }: {
    groupName: string;
    nickname: string;
    joining: boolean;
    error: string | null;
    onNicknameChange: (value: string) => void;
    onSubmit: FormEventHandler<HTMLFormElement>;
}) {
    return <form onSubmit={onSubmit} className="grid min-w-0 gap-5">
        <div data-tone="good" className="message">
            <span className="flex items-center gap-2"><CheckCircle2 size={17} aria-hidden="true" />Invite verified</span>
            <p className="mt-1 break-words font-(family-name:--font-heading) text-2xl font-bold text-ink">{groupName}</p>
        </div>
        <label className="field">
            <span>Your name in this group <small>(optional)</small></span>
            <input value={nickname} onChange={(event) => onNicknameChange(event.target.value)} maxLength={120} placeholder="Use your global display name" className="input" />
            <small>This nickname is only shown inside this group. You can change it later.</small>
        </label>
        {error && <p role="alert" data-tone="bad" className="message">{error}</p>}
        <button type="submit" disabled={joining} className="btn btn-primary">
            <UsersRound size={16} aria-hidden="true" />{joining ? "Joining group…" : "Join group"}
        </button>
    </form>;
}

export function InviteUnavailable({ message }: { message: string }) {
    const copy = invitePreviewErrorCopy(message);
    return <>
        <div role="alert" data-tone="bad" className="message">
            <p>{copy.title}</p>
            <p className="mt-1 font-normal text-ink">{copy.detail}</p>
        </div>
        <Link href="/app" className="btn-text mt-4">Go to my groups<ArrowRight size={15} aria-hidden="true" /></Link>
    </>;
}
