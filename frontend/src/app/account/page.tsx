"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { AppPage } from "@/components/AppShell";
import AccountDataView from "@/components/AccountDataView";
import SessionReminderSettings from "@/components/SessionReminderSettings";
import { downloadMyData, fetchCurrentAccount, fetchMyGroups, fetchOnboardingStatus, type AccountInfo, type MyGroup } from "@/services/api";

export default function AccountPage() {
    const { getToken, isLoaded } = useAuth();
    const [data, setData] = useState<{ account: AccountInfo; groups: MyGroup[]; linked: boolean } | null>(null);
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
                const groups = onboarding.linked && onboarding.terms_accepted ? await fetchMyGroups(token) : [];
                if (active) setData({ account, groups, linked: onboarding.linked });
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
                {data && <AccountDataView {...data} exporting={exporting} onExport={() => void exportData()} />}
                {data?.linked && <SessionReminderSettings email={data.account.email} getToken={getToken} />}
            </div>
        </div>
    </AppPage>;
}
