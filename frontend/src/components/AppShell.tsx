"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useAuth, UserButton } from "@clerk/nextjs";
import { CalendarDays, ChevronRight, Heart, Menu, UserRound, Users } from "lucide-react";

import MembershipSettings from "@/components/MembershipSettings";
import { Modal } from "@/components/Modal";
import { SiteFooter, SiteHeader } from "@/components/SiteFrame";
import { useSupportOffer } from "@/lib/useSupportOffer";

type Section = "groups" | "schedule" | "account";

const sections = [
    { id: "groups", href: "/app", label: "My groups", Icon: Users },
    { id: "schedule", href: "/schedule", label: "My schedule", Icon: CalendarDays },
] as const;

// The full name, because "Support" alone is the help page in the footer.
const SUPPORT = "Support DnD Planner";

export function AppHeader({ active }: { active?: Section }) {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isSupportOpen, setIsSupportOpen] = useState(false);
    const { getToken } = useAuth();
    // The account page has the same choices in its first section.
    const offer = useSupportOffer(active !== "account");

    return (
        <SiteHeader
            homeHref="/app"
            nav={
                <nav aria-label="Main" className="main-nav max-[920px]:hidden">
                    {sections.map(({ id, href, label, Icon }) => (
                        <Link key={id} href={href} aria-current={active === id ? "page" : undefined}><Icon size={18} aria-hidden="true" />{label}</Link>
                    ))}
                </nav>
            }
            action={offer && <button type="button" onClick={() => setIsSupportOpen(true)} className="btn wide-only"><Heart size={17} aria-hidden="true" className="text-accent" />{SUPPORT}</button>}
        >
            <Link href="/account" aria-label="Account / Data" title="Account / Data" aria-current={active === "account" ? "page" : undefined} className="btn-icon wide-only"><UserRound size={20} aria-hidden="true" /></Link>
            <span className="account-slot"><UserButton /></span>
            <button type="button" onClick={() => setIsMenuOpen(true)} aria-label="Menu" className="btn-icon phone-only"><Menu size={23} aria-hidden="true" /></button>
            <Modal open={isMenuOpen} title="Menu" onClose={() => setIsMenuOpen(false)}>
                <nav aria-label="Main" className="menu">
                    {[...sections, { id: "account", href: "/account", label: "Account / Data", Icon: UserRound } as const].map(({ id, href, label, Icon }) => (
                        <Link key={id} href={href} onClick={() => setIsMenuOpen(false)} aria-current={active === id ? "page" : undefined}>
                            <span className="inline-flex items-center gap-2.5"><Icon size={18} aria-hidden="true" />{label}</span>
                            <ChevronRight size={17} aria-hidden="true" />
                        </Link>
                    ))}
                    {/* Last, so nothing moves if it appears late. */}
                    {offer && (
                        <button type="button" onClick={() => { setIsMenuOpen(false); setIsSupportOpen(true); }}>
                            <span className="inline-flex items-center gap-2.5"><Heart size={18} aria-hidden="true" />{SUPPORT}</span>
                            <ChevronRight size={17} aria-hidden="true" />
                        </button>
                    )}
                </nav>
            </Modal>
            {offer && (
                <Modal open={isSupportOpen} title={SUPPORT} onClose={() => setIsSupportOpen(false)}>
                    <MembershipSettings initial={offer} getToken={getToken} onlySupporter />
                </Modal>
            )}
        </SiteHeader>
    );
}

/** The frame of every page behind the sign-in. */
export function AppPage({ active, className = "", children }: { active?: Section; className?: string; children: ReactNode }) {
    return (
        <div className="shell">
            <AppHeader active={active} />
            <main className={className}><div className="page pb-8">{children}</div></main>
            <SiteFooter />
        </div>
    );
}

export function SurfacePanel({ className = "", children }: { className?: string; children: ReactNode }) {
    return <section className={`panel ${className}`}>{children}</section>;
}
