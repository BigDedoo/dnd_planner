import type { ReactNode } from "react";

import { Scene } from "@/components/Scene";
import { SiteFooter, SiteHeader } from "@/components/SiteFrame";

/** One task on its own: signing in, setting up a profile, accepting an invitation. */
export function CenteredPage({ headerTools, children }: { headerTools?: ReactNode; children: ReactNode }) {
    return (
        <div className="shell">
            <SiteHeader>{headerTools}</SiteHeader>
            <main className="centered">
                <div aria-hidden="true" className="centered-scene night"><Scene name="castle" /></div>
                {children}
            </main>
            <SiteFooter />
        </div>
    );
}

export function CenteredCard({ kicker, title, intro, children }: { kicker: string; title: string; intro?: string; children: ReactNode }) {
    return (
        <section className="panel w-full max-w-lg p-6 shadow-[0_24px_60px_#0004] sm:p-8">
            <p className="kicker">{kicker}</p>
            <h1 className="mt-2 text-[30px]">{title}</h1>
            {intro && <p className="mt-2 text-muted">{intro}</p>}
            <div className="mt-5">{children}</div>
        </section>
    );
}
