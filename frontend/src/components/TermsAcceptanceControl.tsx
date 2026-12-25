import Link from "next/link";

export default function TermsAcceptanceControl({ checked, onChange, disabled, version }: {
    checked: boolean; onChange: (value: boolean) => void; disabled?: boolean; version: string;
}) {
    return <div className="space-y-3">
        <label className="flex items-start gap-3 py-2">
            <input type="checkbox" required checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-(--button)" />
            <span>I agree to the <Link href="/terms" target="_blank" rel="noopener" className="link">Terms of Use<span className="sr-only"> (opens a new tab)</span></Link>.</span>
        </label>
        <p className="text-[13px] text-muted">Version {version}. See how DnD Planner handles your data in the <Link href="/privacy" target="_blank" rel="noopener" className="link">Privacy Policy<span className="sr-only"> (opens a new tab)</span></Link>.</p>
    </div>;
}
