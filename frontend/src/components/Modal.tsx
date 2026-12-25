"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({ open, title, onClose, children, keepMounted = false, keepOnOutsideClick = false }: {
    open: boolean;
    title: string;
    onClose: () => void;
    children: ReactNode;
    /** Keeps what the window holds while it is closed. */
    keepMounted?: boolean;
    /** For forms, so a stray click does not lose what was typed. */
    keepOnOutsideClick?: boolean;
}) {
    if (!open && !keepMounted) return null;
    return <Window open={open} title={title} onClose={onClose} keepOnOutsideClick={keepOnOutsideClick}>{children}</Window>;
}

function Window({ open, title, onClose, children, keepOnOutsideClick }: {
    open: boolean;
    title: string;
    onClose: () => void;
    children: ReactNode;
    keepOnOutsideClick: boolean;
}) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();

    // The browser's own dialog keeps the keyboard inside and returns to the button that opened it.
    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        if (!open || !dialog) return;
        if (!dialog.open) dialog.showModal();
        return () => dialog.close();
    }, [open]);

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            className="modal"
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            onMouseDown={(event) => {
                if (event.target !== event.currentTarget || keepOnOutsideClick) return;
                const box = event.currentTarget.getBoundingClientRect();
                const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
                if (!inside) onClose();
            }}
        >
            <div className="modal-head">
                <h2 id={titleId}>{title}</h2>
                <button type="button" onClick={onClose} aria-label="Close" className="btn-icon"><X size={19} aria-hidden="true" /></button>
            </div>
            <div className="modal-body">{children}</div>
        </dialog>
    );
}
