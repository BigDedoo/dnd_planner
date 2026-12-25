"use client";

import { canEnterPlanner } from "@/lib/onboarding";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Show, SignInButton, SignUpButton, UserButton, useAuth } from "@clerk/nextjs";
import { ArrowRight, Sparkles } from "lucide-react";

import { InteractiveGroupDemo } from "@/components/InteractiveGroupDemo";
import { Scene } from "@/components/Scene";
import { SiteFooter, SiteHeader } from "@/components/SiteFrame";
import { independentDisclaimer } from "@/lib/legal";
import { fetchOnboardingStatus } from "@/services/api";

export default function LandingPage() {
    const { getToken, isSignedIn, isLoaded } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!isLoaded || !isSignedIn) return;
        let active = true;
        const redirectSignedInUser = async () => {
            try {
                const token = await getToken();
                const status = await fetchOnboardingStatus(token);
                if (active) router.replace(canEnterPlanner(status) ? "/app" : "/onboarding");
            } catch (error) {
                console.error("Failed to check onboarding status:", error);
            }
        };
        void redirectSignedInUser();
        return () => { active = false; };
    }, [getToken, isLoaded, isSignedIn, router]);

    const start = <>
        <Show when="signed-out"><SignUpButton mode="modal"><button type="button" className="btn btn-primary btn-large">Start planning<ArrowRight size={18} aria-hidden="true" /></button></SignUpButton></Show>
        <Show when="signed-in"><button type="button" onClick={() => router.push("/app")} className="btn btn-primary btn-large">Open my groups<ArrowRight size={18} aria-hidden="true" /></button></Show>
    </>;

    return (
        <div className="shell">
            <SiteHeader>
                <Show when="signed-out">
                    <SignInButton mode="modal"><button type="button" className="btn-text px-2">Sign in</button></SignInButton>
                    <SignUpButton mode="modal"><button type="button" className="btn btn-primary wide-only">Get started</button></SignUpButton>
                </Show>
                <Show when="signed-in">
                    <button type="button" onClick={() => router.push("/app")} className="btn btn-primary wide-only">My groups</button>
                    <span className="account-slot"><UserButton /></span>
                </Show>
            </SiteHeader>

            <main>
                <div className="page">
                    <section className="hero night">
                        <Scene name="castle" />
                        <p className="kicker"><Sparkles size={20} aria-hidden="true" />Tabletop session planner</p>
                        <h1>Gather the party.<br /><em>Set the date.</em></h1>
                        <p>See when everyone’s free and schedule your next game without chasing replies in the group chat.</p>
                        <div className="hero-actions">
                            {start}
                            <a href="#demo" className="btn btn-large">Try the demo</a>
                        </div>
                    </section>
                    <InteractiveGroupDemo />
                    <section className="demo-end">
                        <h2>Ready to find your own night?</h2>
                        {start}
                    </section>
                </div>
            </main>
            <SiteFooter note={independentDisclaimer} />
        </div>
    );
}
