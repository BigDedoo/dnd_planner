/** "Available", "Maybe", "No", or null when the answer is cleared. */
export type AvailabilityAnswer = string | null;

interface DayState {
    wanted: AvailabilityAnswer;
    confirmed: AvailabilityAnswer;
    touched: number;
}

export interface AvailabilityQueueOptions {
    save: (day: string, answer: AvailabilityAnswer) => Promise<unknown>;
    /** The server refused this change, and the day is back to the given answer. */
    onFailed: (day: string, refused: AvailabilityAnswer, restored: AvailabilityAnswer, error: unknown) => void;
    onBusyChange?: (busy: boolean) => void;
}

/**
 * Saves the user's answers one after the other, so quick taps on several days
 * are all kept. When one day changes again before it was sent, only its latest
 * answer goes to the server.
 */
export class AvailabilityQueue {
    private readonly days = new Map<string, DayState>();
    private readonly waiting: string[] = [];
    private sequence = 0;
    private running = false;

    constructor(private readonly options: AvailabilityQueueOptions) {}

    get busy(): boolean {
        return this.running;
    }

    /** `current` is the answer shown before this change. */
    set(day: string, answer: AvailabilityAnswer, current: AvailabilityAnswer): void {
        const state = this.days.get(day);
        const unsaved = state !== undefined && this.isUnsaved(day, state);
        this.days.set(day, {
            wanted: answer,
            confirmed: unsaved ? state.confirmed : current,
            touched: ++this.sequence,
        });
        if (!this.waiting.includes(day)) this.waiting.push(day);
        if (!this.running) void this.run();
    }

    /** Take a mark before reading the calendar, then pass it to `changedSince`. */
    mark(): number {
        return this.sequence;
    }

    /** Answers that a read started at `mark` may have missed. */
    changedSince(mark: number): Array<[day: string, answer: AvailabilityAnswer]> {
        return [...this.days]
            .filter(([day, state]) => state.touched > mark || this.isUnsaved(day, state))
            .map(([day, state]) => [day, state.wanted]);
    }

    private isUnsaved(day: string, state: DayState): boolean {
        return state.wanted !== state.confirmed || this.waiting.includes(day);
    }

    private async run(): Promise<void> {
        this.running = true;
        this.options.onBusyChange?.(true);
        for (let day = this.waiting.shift(); day !== undefined; day = this.waiting.shift()) {
            const state = this.days.get(day)!;
            const sent = state.wanted;
            if (sent === state.confirmed) continue;
            try {
                await this.options.save(day, sent);
                const latest = this.days.get(day)!;
                latest.confirmed = sent;
                latest.touched = ++this.sequence;
            } catch (error) {
                const latest = this.days.get(day)!;
                // A newer answer for this day is still waiting and replaces this one.
                if (this.waiting.includes(day)) continue;
                latest.wanted = latest.confirmed;
                latest.touched = ++this.sequence;
                this.options.onFailed(day, sent, latest.confirmed, error);
            }
        }
        this.running = false;
        this.options.onBusyChange?.(false);
    }
}
