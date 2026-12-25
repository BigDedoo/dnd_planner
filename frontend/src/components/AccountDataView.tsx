import Link from "next/link";
import type { AccountInfo, MyGroup } from "@/services/api";
import { SurfacePanel } from "@/components/AppShell";

export default function AccountDataView({ account, groups, exporting, onExport }: {
    account: AccountInfo; groups: MyGroup[]; exporting: boolean; onExport: () => void;
}) {
    const ownedGroups = groups.filter(group => group.role === "owner");
    return <>
        <SurfacePanel className="space-y-2 p-5 sm:p-6">
            <h2>Account information</h2>
            <p>{account.display_name || account.username || "Your account"}</p>
            {account.username && <p className="text-sm text-muted">Username: {account.username}</p>}
            {account.email && <p className="break-words text-sm text-muted">Email: {account.email}</p>}
            <p className="break-all text-[13px] text-muted">Account ID: {account.id}</p>
        </SurfacePanel>
        <SurfacePanel className="space-y-3 p-5 sm:p-6">
            <h2>Terms & privacy rights</h2>
            <p className="text-sm text-muted">{account.terms_accepted ? `Current Terms accepted: ${account.terms_version}` : "The current Terms have not been accepted. Your account information, export, email preferences and support remain accessible."}</p>
            {account.terms_accepted_at && <p className="text-[13px] text-muted">Last agreement: {account.terms_version} · {new Date(account.terms_accepted_at).toLocaleString()}</p>}
            {!account.terms_accepted && <Link href="/onboarding?next=/account" className="inline-block text-sm link">Review current Terms</Link>}
            <p className="text-sm"><Link href="/support#privacy-rights" className="link">Contact the operator about your privacy rights</Link></p>
        </SurfacePanel>
        <SurfacePanel className="space-y-3 p-5 sm:p-6">
            <h2>Export my data</h2>
            <p className="text-sm text-muted">Download your account, profile, memberships, availability, RSVPs and related personal records as JSON.</p>
            <button onClick={onExport} disabled={exporting} className="btn btn-primary">{exporting ? "Preparing download…" : "Download my data"}</button>
        </SurfacePanel>
        <SurfacePanel className="space-y-3 p-5 sm:p-6">
            <h2>Delete my account / data</h2>
            <p className="text-sm text-muted">Deletion is operator-assisted and requires verification. A support request does not immediately delete your account.</p>
            {!account.terms_accepted && <p className="text-sm text-muted">If you own a group and do not want to accept the Terms, contact Support to arrange ownership resolution. This page does not load group details before acceptance.</p>}
            {ownedGroups.length > 0 ? <>
                <p className="text-sm font-semibold text-warn">Before deletion can proceed, transfer ownership or delete these groups in their settings:</p>
                <ul className="space-y-2">{ownedGroups.map(group => <li key={group.id}><Link href={`/groups/${group.id}/settings`} className="text-sm link">{group.name} · Settings</Link></li>)}</ul>
            </> : <Link href="/support#account-deletion" className="inline-block text-sm font-semibold link">Request account deletion</Link>}
        </SurfacePanel>
    </>;
}
