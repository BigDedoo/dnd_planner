import { Check, X } from "lucide-react";

import type { SessionRsvpStatus } from "@/services/api";
import type { AvailabilityAnswer } from "@/lib/availabilityQueue";
import { answerLabel, answerTone, replyLabel, replyTone, type Tone } from "@/lib/answers";

const answers = ["Available", "Maybe", "No"];
const replies: SessionRsvpStatus[] = ["going", "maybe", "declined"];

/** The same sign everywhere, so an answer never depends on its colour alone. */
export function ToneSign({ tone, size = 15 }: { tone: Tone; size?: number }) {
    if (tone === "good") return <Check size={size} strokeWidth={2.6} aria-hidden="true" />;
    if (tone === "bad") return <X size={size} strokeWidth={2.6} aria-hidden="true" />;
    return <span aria-hidden="true">{tone === "warn" ? "?" : "–"}</span>;
}

export function AvailabilityChoices({ value, disabled = false, onChange }: {
    value: AvailabilityAnswer;
    disabled?: boolean;
    onChange: (answer: AvailabilityAnswer) => void;
}) {
    return (
        <div role="group" aria-label="My availability" className="choices choices-availability">
            {answers.map((answer) => (
                <button key={answer} type="button" disabled={disabled} aria-pressed={value === answer} data-tone={answerTone(answer)} onClick={() => onChange(answer)}>
                    {answerLabel(answer)}
                </button>
            ))}
            <button type="button" disabled={disabled || value === null} onClick={() => onChange(null)}>Clear</button>
        </div>
    );
}

export function ReplyChoices({ value, label = "My reply", onReply }: {
    value: SessionRsvpStatus | null | undefined;
    label?: string;
    onReply: (reply: SessionRsvpStatus) => void;
}) {
    return (
        <div role="group" aria-label={label} className="choices">
            {replies.map((reply) => (
                <button key={reply} type="button" aria-pressed={value === reply} data-tone={replyTone(reply)} onClick={() => onReply(reply)}>
                    <ToneSign tone={replyTone(reply)} />
                    {replyLabel(reply)}
                </button>
            ))}
        </div>
    );
}
