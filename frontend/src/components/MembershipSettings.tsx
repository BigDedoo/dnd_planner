"use client";

import { useEffect, useState, type ReactNode } from "react";
import { format, parseISO } from "date-fns";
import { Check, ExternalLink } from "lucide-react";

import { fetchMembership, openBillingPortal, startMembershipCheckout, type BillingInterval, type Membership } from "@/services/api";

/** What Stripe, or the gift page, says when it sends someone back here. */
export type CheckoutReturn = "success" | "cancelled" | "gift" | null;

const CONFIRMATION_CHECKS = 15;
const CONFIRMATION_CHECK_MS = 2000;

const renewals: Record<BillingInterval, string> = {
    month: "Renews every month until you cancel.",
    year: "Renews every year until you cancel.",
};

function renewalLine({ current_period_end: end, cancel_at_period_end: isEnding }: NonNullable<Membership["subscription"]>): string | null {
    if (!end) return null;
    const day = format(parseISO(end), "d MMMM yyyy");
    return isEnding ? `Cancelled. You stay a Supporter until ${day}.` : `Renews on ${day}.`;
}

function returnMessage(checkoutReturn: CheckoutReturn, isSupporter: boolean, gaveUp: boolean) {
    if (checkoutReturn === "gift") return { tone: "good", text: "Thank you so much for your gift!" };
    if (checkoutReturn === "cancelled") return { tone: undefined, text: "Checkout was cancelled. Nothing was charged." };
    if (checkoutReturn !== "success") return null;
    if (isSupporter) return { tone: "good", text: "Thank you! You are now a Supporter." };
    return gaveUp
        ? { tone: "warn", text: "Stripe has not confirmed your payment yet. Please refresh this page in a few minutes." }
        : { tone: "good", text: "Thank you! Waiting for Stripe to confirm your payment…" };
}

function PlanCard({ title, price, current, children }: { title: ReactNode; price: string; current: boolean; children: ReactNode }) {
    return (
        <div data-current={current || undefined} className="plan">
            <div className="split-row">
                <h3>{title}</h3>
                {current && <span className="badge">Current plan</span>}
            </div>
            <p className="plan-price">{price}</p>
            {children}
        </div>
    );
}

function Included({ children }: { children: ReactNode }) {
    return <li><Check size={16} aria-hidden="true" />{children}</li>;
}

export function MembershipPanel({ membership, busy, error, checkoutReturn, gaveUp = false, onlySupporter = false, onCheckout, onManage }: {
    membership: Membership;
    busy: boolean;
    error: string | null;
    checkoutReturn: CheckoutReturn;
    gaveUp?: boolean;
    /** Leaves out the Free plan, for people who already chose to support the site. */
    onlySupporter?: boolean;
    onCheckout: (interval: BillingInterval) => void;
    onManage: () => void;
}) {
    const [interval, chooseInterval] = useState<BillingInterval>("month");
    const { subscription, prices } = membership;
    const isSupporter = membership.plan === "supporter";
    const message = returnMessage(checkoutReturn, isSupporter, gaveUp);
    const priceOf = (value: BillingInterval) => prices ? `${prices[value]} ${value === "year" ? "a year" : "a month"}` : value === "year" ? "Yearly" : "Monthly";

    return (
        <div className="grid gap-4">
            <p className="text-sm text-muted">DnD Planner is a passion project, made because my friends and I needed it. If it helps your table, you can help keep it running. Players never pay to join a group.</p>
            {message && <p role="status" data-tone={message.tone} className="message">{message.text}</p>}
            {isSupporter && subscription?.status === "past_due" && <p role="status" data-tone="warn" className="message">Your last payment failed. Update your card in Manage billing to stay a Supporter.</p>}
            <div className={onlySupporter ? undefined : "plans"}>
                {!onlySupporter && <PlanCard title="Free" price="€0" current={!isSupporter}>
                    <ul>
                        <Included>Own up to {membership.free_owned_group_limit ?? "a few"} groups</Included>
                        <Included>Join as many groups as you like</Included>
                    </ul>
                    {!isSupporter && <p className="hint">You own {membership.owned_groups} of {membership.owned_group_limit ?? "unlimited"} groups.</p>}
                </PlanCard>}
                <PlanCard
                    title="Supporter"
                    price={isSupporter && subscription?.billing_interval ? priceOf(subscription.billing_interval) : `${priceOf("month")} or ${priceOf("year")}`}
                    current={isSupporter}
                >
                    <ul>
                        <Included>Help keep DnD Planner running</Included>
                        <Included>Own as many groups as you like{onlySupporter && membership.free_owned_group_limit ? `, instead of ${membership.free_owned_group_limit}` : ""}</Included>
                        <Included>Cancel anytime</Included>
                    </ul>
                    {isSupporter ? subscription && <p className="hint">{renewalLine(subscription)}</p> : <>
                        <div role="group" aria-label="How often to pay" className="choices grid-cols-2">
                            {(["month", "year"] as const).map((value) => (
                                <button key={value} type="button" aria-pressed={interval === value} data-tone="accent" onClick={() => chooseInterval(value)}>{priceOf(value)}</button>
                            ))}
                        </div>
                        <button type="button" onClick={() => onCheckout(interval)} disabled={busy} className="btn btn-primary">{busy ? "Opening Stripe…" : "Become a Supporter"}</button>
                        <p className="hint">{renewals[interval]} You pay on Stripe&apos;s secure page.</p>
                    </>}
                    {isSupporter && membership.can_manage_billing && <button type="button" onClick={onManage} disabled={busy} className="btn">{busy ? "Opening Stripe…" : "Manage billing"}</button>}
                </PlanCard>
            </div>
            {!isSupporter && membership.can_manage_billing && <p className="text-sm text-muted">Paid before? <button type="button" onClick={onManage} disabled={busy} className="link">See your invoices</button></p>}
            {membership.gift_url && (
                <div className="split-row flex-wrap gap-3 border-t border-line pt-4">
                    <div>
                        <h3>Prefer a one-time gift?</h3>
                        <p className="text-sm text-muted">Choose any amount. No subscription, and your plan stays the same.</p>
                    </div>
                    <a href={membership.gift_url} target="_blank" rel="noopener noreferrer" className="btn">Send a gift<ExternalLink size={16} aria-hidden="true" /><span className="sr-only"> (opens a new tab)</span></a>
                </div>
            )}
            {error && <p role="alert" data-tone="bad" className="message">{error}</p>}
        </div>
    );
}

export default function MembershipSettings({ initial, getToken, checkoutReturn = null, onlySupporter }: {
    initial: Membership;
    getToken: () => Promise<string | null>;
    checkoutReturn?: CheckoutReturn;
    onlySupporter?: boolean;
}) {
    const [membership, setMembership] = useState(initial);
    const [checks, setChecks] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Stripe confirms a payment a few seconds after sending the person back.
    const isWaiting = checkoutReturn === "success" && membership.plan === "free" && checks < CONFIRMATION_CHECKS;
    useEffect(() => {
        if (!isWaiting) return;
        let active = true;
        const timer = window.setTimeout(async () => {
            const latest = await getToken().then(fetchMembership).catch(() => null);
            if (!active) return;
            if (latest) setMembership(latest);
            setChecks((count) => count + 1);
        }, CONFIRMATION_CHECK_MS);
        return () => {
            active = false;
            window.clearTimeout(timer);
        };
    }, [isWaiting, checks, getToken]);

    // Going back from Stripe can show this page exactly as it was left.
    useEffect(() => {
        const release = (event: PageTransitionEvent) => { if (event.persisted) setBusy(false); };
        window.addEventListener("pageshow", release);
        return () => window.removeEventListener("pageshow", release);
    }, []);

    const redirect = async (open: (token: string | null) => Promise<string>) => {
        setBusy(true);
        setError(null);
        try {
            window.location.assign(await open(await getToken()));
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : "Could not reach Stripe. Please try again.");
            setBusy(false);
        }
    };

    return (
        <MembershipPanel
            membership={membership}
            busy={busy}
            error={error}
            checkoutReturn={checkoutReturn}
            gaveUp={checks >= CONFIRMATION_CHECKS}
            onlySupporter={onlySupporter}
            onCheckout={(interval) => void redirect((token) => startMembershipCheckout(interval, token))}
            onManage={() => void redirect(openBillingPortal)}
        />
    );
}
