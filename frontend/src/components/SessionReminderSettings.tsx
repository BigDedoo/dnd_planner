"use client";

import { useEffect, useState } from "react";
import { SurfacePanel } from "@/components/AppShell";
import { fetchNotificationPreferences, updateImportantSessionEmails, updateNotificationPreferences, type SessionReminderMinutes } from "@/services/api";

export const reminderOptions: { value: SessionReminderMinutes; label: string }[] = [
    { value: null, label: "Off" },
    { value: 60, label: "1 hour before" },
    { value: 180, label: "3 hours before" },
    { value: 720, label: "12 hours before" },
    { value: 1440, label: "1 day before" },
    { value: 4320, label: "3 days before" },
    { value: 10080, label: "7 days before" },
];

export function SessionReminderForm({ value, importantEmailsEnabled = true, hasEmail, loading, saving, disabled, error, notice, onChange, onSave, onImportantChange = () => {}, onImportantSave = () => {} }: {
    value: SessionReminderMinutes; hasEmail: boolean; loading: boolean; saving: boolean; disabled: boolean;
    importantEmailsEnabled?: boolean; error: string | null; notice: string | null;
    onChange: (value: SessionReminderMinutes) => void; onSave: () => void;
    onImportantChange?: (enabled: boolean) => void; onImportantSave?: () => void;
}) {
    return <SurfacePanel className="space-y-3 p-5 sm:p-6">
        <h2>Notifications</h2>
        <p className="text-sm text-muted">Choose when you&apos;d like a reminder before a timed session. If you haven&apos;t RSVP&apos;d, we&apos;ll ask you to respond instead. Sessions you declined won&apos;t trigger a reminder.</p>
        {!hasEmail && <p className="text-sm font-semibold text-warn">Delivery requires an email on your sign-in account. No reminder or important session update can be sent until one is available.</p>}
        <label className="field">Session reminder
            <select value={value ?? "off"} onChange={event => onChange(event.target.value === "off" ? null : Number(event.target.value) as SessionReminderMinutes)} disabled={loading || saving || disabled} className="input">
                {reminderOptions.map(option => <option key={option.value ?? "off"} value={option.value ?? "off"}>{option.label}</option>)}
            </select>
        </label>
        {loading && <p role="status" className="text-sm text-muted">Loading reminder preference…</p>}
        {error && <p role="alert" data-tone="bad" className="message">{error}</p>}
        {notice && <p role="status" data-tone="good" className="message">{notice}</p>}
        <button onClick={onSave} disabled={loading || saving || disabled} className="btn btn-primary">{saving ? "Saving…" : "Save reminder"}</button>
        <div className="border-t border-line pt-4">
            <label className="field">Important session updates by email
                <select value={importantEmailsEnabled ? "on" : "off"} onChange={event => onImportantChange(event.target.value === "on")} disabled={loading || saving || disabled} className="input">
                    <option value="on">On</option><option value="off">Off</option>
                </select>
            </label>
            <p className="mt-2 text-sm text-muted">Receive an email when a session is scheduled, changed, or cancelled.</p>
            <button onClick={onImportantSave} disabled={loading || saving || disabled} className="btn mt-3">{saving ? "Saving…" : "Save email updates"}</button>
        </div>
    </SurfacePanel>;
}

export default function SessionReminderSettings({ email, getToken }: { email: string | null; getToken: () => Promise<string | null> }) {
    const [value, setValue] = useState<SessionReminderMinutes>(1440);
    const [importantEmailsEnabled, setImportantEmailsEnabled] = useState(true);
    const [loaded, setLoaded] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    useEffect(() => {
        let active = true;
        void (async () => {
            try {
                const result = await fetchNotificationPreferences(await getToken());
                if (active) { setValue(result.session_reminder_minutes); setImportantEmailsEnabled(result.important_session_emails_enabled); setLoaded(true); }
            } catch (failure) {
                if (active) setError(failure instanceof Error ? failure.message : "Could not load reminder preferences.");
            } finally { if (active) setLoading(false); }
        })();
        return () => { active = false; };
    }, [getToken]);
    const save = async () => {
        setSaving(true); setError(null); setNotice(null);
        try {
            const result = await updateNotificationPreferences(value, await getToken());
            setValue(result.session_reminder_minutes);
            setNotice("Session reminder updated.");
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : "Could not save reminder preference.");
        } finally { setSaving(false); }
    };
    const saveImportant = async () => {
        setSaving(true); setError(null); setNotice(null);
        try {
            const result = await updateImportantSessionEmails(importantEmailsEnabled, await getToken());
            setImportantEmailsEnabled(result.important_session_emails_enabled);
            setNotice("Important session emails updated.");
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : "Could not save email update preference.");
        } finally { setSaving(false); }
    };
    return <SessionReminderForm value={value} importantEmailsEnabled={importantEmailsEnabled} hasEmail={Boolean(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))} loading={loading} saving={saving} disabled={!loaded} error={error} notice={notice} onChange={next => { setValue(next); setNotice(null); }} onSave={() => void save()} onImportantChange={next => { setImportantEmailsEnabled(next); setNotice(null); }} onImportantSave={() => void saveImportant()} />;
}
