"use client";

import { useState } from "react";
import { Check, ChevronDown, Globe, Users } from "lucide-react";

import { Modal } from "@/components/Modal";
import { availabilityModeChoices } from "@/lib/availabilityMode";
import type { AvailabilityMode } from "@/services/api";

/** Says which answers this group uses, and changes it. */
export function AvailabilityModeControl({ mode, updating, error, onSwitch }: {
    mode: AvailabilityMode;
    updating: boolean;
    error: string | null;
    onSwitch: (mode: AvailabilityMode) => Promise<boolean>;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const Icon = mode === "global" ? Globe : Users;

    return <>
        <button type="button" onClick={() => setIsOpen(true)} aria-haspopup="dialog" aria-label={`Availability mode: ${mode === "global" ? "Global" : "This group"}`} className="btn-text shrink-0">
            <Icon size={15} aria-hidden="true" />{mode === "global" ? "Global" : "This group"}<ChevronDown size={14} aria-hidden="true" />
        </button>
        <Modal open={isOpen} title="My availability" onClose={() => setIsOpen(false)}>
            <AvailabilityModeChoices mode={mode} updating={updating} error={error} onSwitch={(next) => {
                void onSwitch(next).then((done) => { if (done) setIsOpen(false); });
            }} />
        </Modal>
    </>;
}

export function AvailabilityModeChoices({ mode, updating, error, onSwitch }: {
    mode: AvailabilityMode;
    updating: boolean;
    error: string | null;
    onSwitch: (mode: AvailabilityMode) => void;
}) {
    return <>
        <p className="text-muted"><strong className="text-ink">Global:</strong> your answers are shared with all your groups that use Global.</p>
        <p className="text-muted"><strong className="text-ink">This group only:</strong> your answers here stay separate. The first time, they start as a copy of your Global answers.</p>
        <div role="group" aria-label="Availability mode" className="menu">
            {availabilityModeChoices.map((choice) => (
                <button key={choice.value} type="button" disabled={updating} aria-pressed={mode === choice.value} onClick={() => onSwitch(choice.value)}>
                    {choice.label}{mode === choice.value && <Check size={17} aria-hidden="true" />}
                </button>
            ))}
        </div>
        {error && <p role="alert" data-tone="bad" className="message">{error}</p>}
    </>;
}
