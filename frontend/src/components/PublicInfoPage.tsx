import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/SiteFrame";
import { independentDisclaimer } from "@/lib/legal";

export default function PublicInfoPage({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div className="shell">
            <SiteHeader />
            <main>
                <div className="page prose-page">
                    <h1>{title}</h1>
                    {children}
                </div>
            </main>
            <SiteFooter note={independentDisclaimer} />
        </div>
    );
}
