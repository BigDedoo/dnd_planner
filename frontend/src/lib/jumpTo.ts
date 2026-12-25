/** Scrolls to a part of the page and moves the keyboard there too. */
export function jumpTo(element: HTMLElement | null, block: ScrollLogicalPosition = "start") {
    if (!element) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollIntoView({ behavior: calm ? "auto" : "smooth", block });
    element.focus({ preventScroll: true });
}

/** On small screens the selected day is below the calendar instead of next to it. */
export const isStacked = () => window.matchMedia("(max-width: 920px)").matches;
