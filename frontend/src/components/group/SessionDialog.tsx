"use client";

import { useState, type FormEvent } from "react";

import { Modal } from "@/components/Modal";
import { longDay } from "@/lib/sessionDisplay";
import { addMinutesToTime, endsNextDay, sessionDuration } from "@/lib/sessionTimes";
import type { ConfirmedSession, SessionDetails } from "@/services/api";

export function SessionDialog({ day, timezone, session, saving = false, error = null, onSave, onCancelSession, onClose }: {
    day: string;
    timezone: string;
    session?: ConfirmedSession;
    saving?: boolean;
    error?: string | null;
    onSave: (details: SessionDetails) => void;
    onCancelSession: () => void;
    onClose: () => void;
}) {
    const firstStart = session?.start_time?.slice(0, 5) || "19:00";
    const [title, setTitle] = useState(session?.title || "");
    const [start, setStart] = useState(firstStart);
    const [end, setEnd] = useState(addMinutesToTime(firstStart, session?.duration_minutes || 240));
    const [notes, setNotes] = useState(session?.notes || "");
    const [timeError, setTimeError] = useState<string | null>(null);

    const save = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (saving) return;
        const duration = sessionDuration(start, end);
        if ("error" in duration) {
            setTimeError(duration.error);
            return;
        }
        onSave({ title: title.trim() || null, start_time: start, duration_minutes: duration.minutes, notes: notes.trim() || null });
    };

    return (
        <Modal open title={session ? "Edit session" : "Schedule session"} onClose={onClose} keepOnOutsideClick>
            <p className="text-muted">{longDay(day)} · {timezone}</p>
            <form onSubmit={save} className="grid gap-3">
                <label className="field"><span>Title <small>(optional)</small></span><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className="input" /></label>
                <div className="grid grid-cols-2 gap-3">
                    <label className="field">Start time<input type="time" required value={start} onChange={(event) => { setStart(event.target.value); setTimeError(null); }} className="input" /></label>
                    <label className="field"><span>End time{endsNextDay(start, end) && <small> (next day)</small>}</span><input type="time" required value={end} onChange={(event) => { setEnd(event.target.value); setTimeError(null); }} className="input" /></label>
                </div>
                <label className="field"><span>Notes <small>(optional)</small></span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={4000} rows={3} className="input" /></label>
                {(timeError || error) && <p role="alert" data-tone="bad" className="message">{timeError || error}</p>}
                <button type="submit" disabled={saving} className="btn btn-primary">{saving ? "Saving…" : session ? "Save changes" : "Schedule session"}</button>
                {session && <button type="button" onClick={onCancelSession} disabled={saving} className="btn btn-danger">Cancel session</button>}
            </form>
        </Modal>
    );
}
