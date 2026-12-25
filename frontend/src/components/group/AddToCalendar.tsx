"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { CalendarPlus, Download, ExternalLink } from "lucide-react";

import { Modal } from "@/components/Modal";
import { googleCalendarUrl } from "@/lib/calendarExport";
import { downloadGroupSessionIcs, type ConfirmedSession } from "@/services/api";

export function AddToCalendar({ session, groupName }: { session: ConfirmedSession; groupName: string }) {
    const { getToken } = useAuth();
    const [isOpen, setIsOpen] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const download = async () => {
        setError(null);
        try {
            await downloadGroupSessionIcs(session.group_id, session.day, await getToken());
            setIsOpen(false);
        } catch (failure) {
            console.error("Failed to export session:", failure);
            setError("Could not download this calendar event. Please try again.");
        }
    };

    return <>
        <button type="button" onClick={() => { setError(null); setIsOpen(true); }} aria-haspopup="dialog" className="btn-text"><CalendarPlus size={16} aria-hidden="true" />Add to calendar</button>
        <Modal open={isOpen} title="Add to calendar" onClose={() => setIsOpen(false)}>
            <div className="menu">
                <button type="button" onClick={() => void download()}>Download calendar file (.ics)<Download size={17} aria-hidden="true" /></button>
                <a href={googleCalendarUrl(session, groupName)} target="_blank" rel="noreferrer" onClick={() => setIsOpen(false)}>Add to Google Calendar<ExternalLink size={17} aria-hidden="true" /></a>
            </div>
            {error && <p role="alert" data-tone="bad" className="message">{error}</p>}
        </Modal>
    </>;
}
