"use client";

import { useState } from "react";
import { addMonths, format, setMonth, startOfMonth } from "date-fns";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

import { Modal } from "@/components/Modal";

/** The month on screen, with the ways to change it. */
export function MonthBar({ month, onChange, onToday }: {
    month: Date;
    onChange: (month: Date) => void;
    onToday: () => void;
}) {
    const [pickerYear, setPickerYear] = useState<Date | null>(null);
    const thisMonth = format(month, "yyyy-MM");

    return (
        <div className="month-bar">
            <h2 className="mr-auto">
                <button type="button" onClick={() => setPickerYear(month)} aria-haspopup="dialog" title="Choose a month" className="month-name">
                    {format(month, "MMMM yyyy")}<ChevronDown size={17} aria-hidden="true" />
                </button>
            </h2>
            <button type="button" onClick={onToday} className="btn btn-today">Today</button>
            <button type="button" onClick={() => onChange(addMonths(month, -1))} aria-label="Previous month" title="Previous month" className="btn-icon"><ChevronLeft size={18} aria-hidden="true" /></button>
            <button type="button" onClick={() => onChange(addMonths(month, 1))} aria-label="Next month" title="Next month" className="btn-icon"><ChevronRight size={18} aria-hidden="true" /></button>
            <Modal open={pickerYear !== null} title="Go to month" onClose={() => setPickerYear(null)}>
                {pickerYear && <>
                    <div className="split-row">
                        <button type="button" onClick={() => setPickerYear(addMonths(pickerYear, -12))} aria-label="Previous year" className="btn-icon"><ChevronLeft size={18} aria-hidden="true" /></button>
                        <strong aria-live="polite" className="text-lg">{format(pickerYear, "yyyy")}</strong>
                        <button type="button" onClick={() => setPickerYear(addMonths(pickerYear, 12))} aria-label="Next year" className="btn-icon"><ChevronRight size={18} aria-hidden="true" /></button>
                    </div>
                    <div className="month-choices">
                        {Array.from({ length: 12 }, (_, index) => setMonth(startOfMonth(pickerYear), index)).map((choice) => (
                            <button
                                key={choice.getMonth()}
                                type="button"
                                aria-current={format(choice, "yyyy-MM") === thisMonth ? "date" : undefined}
                                onClick={() => {
                                    setPickerYear(null);
                                    onChange(choice);
                                }}
                                className="btn"
                            >
                                {format(choice, "MMM")}<span className="sr-only"> {format(choice, "yyyy")}</span>
                            </button>
                        ))}
                    </div>
                </>}
            </Modal>
        </div>
    );
}
