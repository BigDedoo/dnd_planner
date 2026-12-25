import type { ReactNode } from "react";
import { ExternalLink, Sparkles } from "lucide-react";

import { bestDateReason, type BestDateRecommendation } from "@/lib/bestDates";
import { shortDay } from "@/lib/sessionDisplay";

export function BestDates({ dates, loading = false, memberCount, selectedDay, hasOtherSession, onSelect, id, children }: {
    dates: BestDateRecommendation[];
    loading?: boolean;
    memberCount: number;
    selectedDay: string;
    hasOtherSession: (day: string) => boolean;
    onSelect: (day: string) => void;
    id?: string;
    children?: ReactNode;
}) {
    return (
        <section id={id} aria-label="Best open dates" className="best">
            <div className="split-row">
                <h2 className="panel-title"><Sparkles size={21} aria-hidden="true" />Best open dates</h2>
                {children}
            </div>
            <div className="picks">
                {dates.length === 0 && !loading && <p>Mark a day available or maybe to suggest a date.</p>}
                {dates.map((date, index) => (
                    <button key={date.day} type="button" aria-pressed={date.day === selectedDay} onClick={() => onSelect(date.day)} className="pick">
                        <strong>{shortDay(date.day)}</strong>
                        <span className="pick-count">{bestDateReason(date, memberCount)}</span>
                        {hasOtherSession(date.day)
                            ? <span data-conflict className="pick-tag"><ExternalLink size={13} aria-hidden="true" />Other group</span>
                            : index === 0 && <span className="pick-tag">Best</span>}
                    </button>
                ))}
            </div>
        </section>
    );
}
