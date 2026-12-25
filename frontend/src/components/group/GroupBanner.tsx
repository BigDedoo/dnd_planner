"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, ChevronDown, ChevronRight, Crown, Globe, List, Shield, SlidersHorizontal, Users } from "lucide-react";

import { Modal } from "@/components/Modal";
import { Scene } from "@/components/Scene";
import { playerCount, roleLabel } from "@/lib/answers";
import { groupScene } from "@/lib/scenes";
import type { GroupDetail, MyGroup } from "@/services/api";

type GroupPage = "" | "/sessions" | "/settings";

/** The top of every page of a group: its name, the other groups, and the group's pages. */
export function GroupBanner({ group, groups, page, onShowMembers, children }: {
    group: GroupDetail;
    groups: MyGroup[];
    page: GroupPage;
    onShowMembers?: () => void;
    children?: ReactNode;
}) {
    const router = useRouter();
    const [isSwitching, setIsSwitching] = useState(false);
    const members = <><Users size={16} aria-hidden="true" />{playerCount(group.members.length)}</>;
    const name = (
        <button type="button" onClick={() => setIsSwitching(true)} aria-haspopup="dialog" title="Switch group">
            {group.name}<ChevronDown size={21} aria-hidden="true" />
        </button>
    );

    return (
        <section aria-label="Group" className="banner night">
            <Scene name={groupScene(groups, group.id).scene} />
            <div className="min-w-0">
                {page === "" ? <h1 className="banner-name">{name}</h1> : <p className="banner-name">{name}</p>}
                <div className="banner-meta">
                    <span>
                        {group.role === "owner" ? <Crown size={16} aria-hidden="true" /> : group.role === "organizer" ? <Shield size={16} aria-hidden="true" /> : null}
                        {roleLabel(group.role)}
                    </span>
                    {onShowMembers ? <button type="button" onClick={onShowMembers} aria-haspopup="dialog">{members}</button> : <span>{members}</span>}
                    <span><Globe size={15} aria-hidden="true" />{group.timezone}</span>
                </div>
            </div>
            <div className="banner-tools">
                {page !== "" && <Link href={`/groups/${group.id}`} className="btn"><CalendarDays size={18} aria-hidden="true" />Calendar</Link>}
                {page !== "/sessions" && <Link href={`/groups/${group.id}/sessions`} className="btn"><List size={18} aria-hidden="true" />Sessions</Link>}
                {children}
                {page !== "/settings" && <Link href={`/groups/${group.id}/settings`} aria-label="Group settings" title="Group settings" className="btn btn-square"><SlidersHorizontal size={18} aria-hidden="true" /></Link>}
            </div>
            <Modal open={isSwitching} title="Switch group" onClose={() => setIsSwitching(false)}>
                <div className="menu">
                    {groups.map((other) => {
                        const isCurrent = other.id === group.id;
                        const { Icon } = groupScene(groups, other.id);
                        return (
                            <button
                                key={other.id}
                                type="button"
                                aria-current={isCurrent ? "true" : undefined}
                                onClick={() => {
                                    setIsSwitching(false);
                                    if (!isCurrent) router.push(`/groups/${other.id}${page}`);
                                }}
                            >
                                <span className="inline-flex min-w-0 items-center gap-2.5"><Icon size={18} aria-hidden="true" /><span className="min-w-0 break-words">{other.name}</span></span>
                                {isCurrent ? <Check size={17} aria-hidden="true" /> : <ChevronRight size={17} aria-hidden="true" />}
                            </button>
                        );
                    })}
                    <Link href="/app"><span>All my groups</span><ChevronRight size={17} aria-hidden="true" /></Link>
                </div>
            </Modal>
        </section>
    );
}
