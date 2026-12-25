import type { ReactNode } from "react";
import Link from "next/link";

import LegalLinks from "@/components/LegalLinks";
import { ThemeToggle } from "@/components/ThemeToggle";

export function Brand({ href }: { href: string }) {
    return (
        <Link href={href} className="brand">
            <svg width="33" height="33" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 1 22 7v11l-10 5L2 18V7Z M2 7l10-2 10 2-4 10-6 6-6-6ZM6 17 12 5l6 12ZM12 1v4M2 18l4-1m12 0 4 1" />
            </svg>
            DnD Planner
        </Link>
    );
}

export function SiteHeader({ homeHref = "/", nav, children }: { homeHref?: string; nav?: ReactNode; children?: ReactNode }) {
    return (
        <header className="site-header">
            <div className="page">
                <Brand href={homeHref} />
                {nav}
                <div className="header-tools">
                    <ThemeToggle />
                    {children}
                </div>
            </div>
        </header>
    );
}

export function SiteFooter({ note }: { note?: string }) {
    return (
        <footer className="site-footer">
            <div className="page">
                <p className="max-w-xl text-[13px] text-muted max-[920px]:text-center">{note ?? "DnD Planner"}</p>
                <LegalLinks />
            </div>
        </footer>
    );
}
