"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { Heart } from "lucide-react";
import { AppPage, SurfacePanel } from "@/components/AppShell";
import AccountDataView from "@/components/AccountDataView";
import MembershipSettings, { type CheckoutReturn } from "@/components/MembershipSettings";
import SessionReminderSettings from "@/components/SessionReminderSettings";
import { downloadMyData, fetchCurrentAccount, fetchMembership, fetchMyGroups, fetchOnboardingStatus, type AccountInfo, type Membership, type MyGroup } from "@/services/api";

function checkoutReturnFromUrl(): CheckoutReturn {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get("support") === "thanks") return "gift";
    const value = params.get("membership");
    return value === "success" || value === "cancelled" ? value : null;
}

export default function AccountPage() {
    const { getToken, isLoaded } = useAuth();
    const [data, setData] = useState<{ account: AccountInfo; groups: MyGroup[]; linked: boolean } | null>(null);
    const [membership, setMembership] = useState<Membership | null>(null);
    const [membershipError, setMembershipError] = useState(false);
    // Only shown after the account has loaded, so it cannot differ from what the server sent.
    const [checkoutReturn] = useState(checkoutReturnFromUrl);
    const [error, setError] = useState<string | null>(null);
    const [exporting, setExporting] = useState(false);
    useEffect(() => {
        if (!isLoaded) return;
        let active = true;
        void (async () => {
            try {
                const token = await getToken();
                const [account, onboarding] = await Promise.all([fetchCurrentAccount(token), fetchOnboardingStatus(token)]);
                // Unlinked accounts can export or request deletion without creating a profile.
                const canUsePlanner = onboarding.linked && onboarding.terms_accepted;
                const [groups, plan] = canUsePlanner
                    ? await Promise.all([fetchMyGroups(token), fetchMembership(token).catch(() => "failed" as const)])
                    : [[], null];
                if (!active) return;
                setMembership(plan === "failed" ? null : plan);
                setMembershipError(plan === "failed");
                setData({ account, groups, linked: onboarding.linked });
            } catch {
                if (active) setError("Could not load your account and groups. Please refresh to try again.");
            }
        })();
        return () => { active = false; };
    }, [getToken, isLoaded]);
    const exportData = async () => {
        setExporting(true);
        setError(null);
        try { await downloadMyData(await getToken()); }
        catch { setError("Could not download your data. Please try again."); }
        finally { setExporting(false); }
    };
    return <AppPage active="account">
        <div className="page-narrow mx-auto">
            <div className="page-head"><h1>Account &amp; data</h1></div>
            {error && <p role="alert" data-tone="bad" className="message mb-5">{error}</p>}
            {!data && !error && <><p role="status" className="sr-only">Loading account…</p><div className="skeleton h-[420px]" /></>}
            <div className="grid gap-5">
                {data && membershipError && <p role="alert" data-tone="bad" className="message">Your membership could not be loaded. Please refresh the page.</p>}
                {data && membership?.billing_enabled && (
                    <SurfacePanel className="grid gap-2 p-5 sm:p-6">
                        <h2 className="panel-title"><Heart size={21} aria-hidden="true" />Support DnD Planner</h2>
                        <MembershipSettings initial={membership} getToken={getToken} checkoutReturn={checkoutReturn} />
                    </SurfacePanel>
                )}
                {data && <AccountDataView {...data} exporting={exporting} onExport={() => void exportData()} />}
                {data?.linked && <SessionReminderSettings email={data.account.email} getToken={getToken} />}
            </div>
        </div>
    </AppPage>;
}
