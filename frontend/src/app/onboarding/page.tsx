"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { UserButton, useAuth } from "@clerk/nextjs";
import { useRouter, useSearchParams } from "next/navigation";

import { CenteredCard, CenteredPage } from "@/components/CenteredPage";
import TermsAcceptanceControl from "@/components/TermsAcceptanceControl";
import {
    completeOnboarding,
    fetchOnboardingStatus,
    acceptTerms,
    type OnboardingStatus,
} from "@/services/api";
import { safeOnboardingNext } from "@/lib/onboarding";

export default function OnboardingPage() {
    return (
        <Suspense fallback={<div className="min-h-screen" />}>
            <OnboardingForm />
        </Suspense>
    );
}

function OnboardingForm() {
    const { getToken, isLoaded } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();
    const [displayName, setDisplayName] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [status, setStatus] = useState<OnboardingStatus | null>(null);
    const [agreed, setAgreed] = useState(false);
    const nextPath = safeOnboardingNext(searchParams.get("next"));

    useEffect(() => {
        let active = true;
        const loadStatus = async () => {
            if (!isLoaded) return;
            try {
                const token = await getToken();
                const status = await fetchOnboardingStatus(token);
                if (!active) return;
                setStatus(status);
                if (status.linked && status.terms_accepted) {
                    router.replace(nextPath);
                    return;
                }
                setDisplayName(status.suggested_display_name || "");
            } catch (err) {
                if (active) {
                    console.error("Failed to load onboarding:", err);
                    setError("We could not prepare your DnD Planner profile.");
                }
            } finally {
                if (active) setIsLoading(false);
            }
        };
        void loadStatus();
        return () => { active = false; };
    }, [getToken, isLoaded, nextPath, router]);

    const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!status) return;
        if (!status.terms_accepted && !agreed) {
            setError("Please read and agree to the Terms of Use to continue.");
            return;
        }
        if (!status.linked && !displayName.trim()) {
            setError("Choose a display name to continue.");
            return;
        }
        try {
            setIsSubmitting(true);
            setError(null);
            const token = await getToken();
            if (!status.terms_accepted) await acceptTerms(status.current_terms_version, token);
            if (!status.linked) await completeOnboarding(displayName, token);
            router.replace(nextPath);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not create your profile.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <CenteredPage headerTools={<span className="account-slot"><UserButton /></span>}>
            <CenteredCard kicker="One last step" title={status?.linked ? "Review the Terms of Use" : "Welcome to DnD Planner"}>
                {isLoading ? (
                    <p className="text-muted">Preparing your profile…</p>
                ) : status && (
                    <form onSubmit={handleCreate} className="grid gap-5">
                        {status.linked ? <p className="text-muted">Your existing profile is ready. Please review and agree to the current Terms before returning to the planner. You do not need to create a new profile.</p> : <>
                            <p className="text-muted">Choose the name you use across DnD Planner. You can set a different nickname in each group later.</p>
                            <label className="field">Display name<input required autoFocus value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={120} className="input" /></label>
                        </>}
                        {!status.terms_accepted && <TermsAcceptanceControl checked={agreed} onChange={setAgreed} disabled={isSubmitting} version={status.current_terms_version} />}
                        <button disabled={isSubmitting || (!status.terms_accepted && !agreed)} className="btn btn-primary">{isSubmitting ? "Saving…" : "Continue"}</button>
                    </form>
                )}
                {error && <p role="alert" data-tone="bad" className="message mt-4">{error}</p>}
                <p className="mt-5 text-sm text-muted">Not ready to agree? Use your account menu to sign out. <Link href="/account" className="link">Account / Data</Link> and <Link href="/support" className="link">Support</Link> remain available.</p>
            </CenteredCard>
        </CenteredPage>
    );
}
