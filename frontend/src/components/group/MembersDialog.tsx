"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { ChevronRight } from "lucide-react";

import { Avatar } from "@/components/group/DayPanel";
import { Modal } from "@/components/Modal";
import { roleLabel } from "@/lib/answers";
import { updateOwnGroupNickname, type GroupDetail, type GroupMember } from "@/services/api";

export function MembersDialog({ group, onRenamed, onInvite, onClose }: {
    group: GroupDetail;
    onRenamed: (member: GroupMember) => void;
    onInvite?: () => void;
    onClose: () => void;
}) {
    const { getToken } = useAuth();
    const me = group.members.find((member) => member.id === group.current_user_id);
    const [nickname, setNickname] = useState(me?.nickname || "");
    const [saving, setSaving] = useState(false);
    const [result, setResult] = useState<{ tone: "good" | "bad"; message: string } | null>(null);

    const save = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setResult(null);
        try {
            const member = await updateOwnGroupNickname(group.id, nickname.trim() || null, await getToken());
            setNickname(member.nickname || "");
            onRenamed(member);
            setResult({ tone: "good", message: `You are now ${member.display_name} in this group.` });
        } catch (failure) {
            console.error("Failed to update group nickname:", failure);
            setResult({ tone: "bad", message: "Could not update your name in this group. Please try again." });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal open title="Members" onClose={onClose}>
            <ul className="grid gap-2.5">
                {group.members.map((member, index) => (
                    <li key={member.id} className="flex items-center gap-2.5">
                        <Avatar name={member.display_name} index={index} />
                        <strong className="min-w-0 flex-1 break-words">{member.display_name}{member.id === group.current_user_id && " (you)"}</strong>
                        <span className="text-sm text-muted">{roleLabel(member.role)}</span>
                    </li>
                ))}
            </ul>
            <form onSubmit={(event) => void save(event)} className="grid gap-3 border-t border-line pt-4">
                <label className="field">
                    Your name in this group
                    <input value={nickname} onChange={(event) => setNickname(event.target.value)} maxLength={120} placeholder={me?.nickname ? undefined : me?.display_name} className="input" />
                    <small>Leave it empty to use your usual display name.</small>
                </label>
                {result && <p role={result.tone === "bad" ? "alert" : "status"} data-tone={result.tone} className="message">{result.message}</p>}
                <button type="submit" disabled={saving || nickname.trim() === (me?.nickname || "")} className="btn btn-primary">{saving ? "Saving…" : "Save name"}</button>
            </form>
            <div className="menu border-t border-line pt-4">
                {onInvite && <button type="button" onClick={onInvite}>Invite players<ChevronRight size={17} aria-hidden="true" /></button>}
                <Link href={`/groups/${group.id}/settings`}>{group.role === "member" ? "Group settings" : "Manage members and roles"}<ChevronRight size={17} aria-hidden="true" /></Link>
            </div>
        </Modal>
    );
}
