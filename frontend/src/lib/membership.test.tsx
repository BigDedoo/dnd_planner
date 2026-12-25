import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MembershipPanel } from "../components/MembershipSettings";
import { canSupport } from "./useSupportOffer";
import { createGroup, fetchMembership, GroupLimitError, openBillingPortal, startMembershipCheckout, type Membership } from "../services/api";

vi.mock("@clerk/nextjs", () => ({ useAuth: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

const free: Membership = { billing_enabled: true, plan: "free", owned_groups: 2, owned_group_limit: 2, subscription: null, can_manage_billing: false,
    free_owned_group_limit: 2, prices: { month: "€3.90", year: "€39" }, gift_url: "https://buy.stripe.com/test_gift" };
const supporter: Membership = {
    ...free, plan: "supporter", owned_group_limit: null, can_manage_billing: true,
    subscription: { status: "active", billing_interval: "year", current_period_end: "2027-10-17T00:00:00Z", cancel_at_period_end: false },
};
const panel = (membership: Membership, extra: Partial<Parameters<typeof MembershipPanel>[0]> = {}) => renderToStaticMarkup(createElement(MembershipPanel, {
    membership, busy: false, error: null, checkoutReturn: null, onCheckout: vi.fn(), onManage: vi.fn(), ...extra,
}));

describe("membership", () => {
    it("offers both ways to pay on the free plan and shows the group allowance", () => {
        const html = panel(free);
        expect(html).toMatch(/>Free<\/h3><span[^>]*>Current plan/);
        expect(html).toContain("You own 2 of 2 groups");
        expect(html).toContain("Become a Supporter");
        expect(html).toMatch(/aria-pressed="true"[^>]*>€3.90 a month</);
        expect(html).toMatch(/aria-pressed="false"[^>]*>€39 a year</);
        expect(html).toContain("Renews every month until you cancel.");
        expect(html).not.toContain(">Manage billing</button>");
        expect(html).toContain("€3.90 a month or €39 a year");
        expect(html).toContain("Own up to 2 groups");
        expect(html).toContain('href="https://buy.stripe.com/test_gift"');
    });

    it("invites people to support the site only while payments are on and they are not a Supporter", () => {
        expect(canSupport(free)).toBe(true);
        expect(canSupport(supporter)).toBe(false);
        expect(canSupport({ ...free, billing_enabled: false })).toBe(false);
    });

    it("leaves out the Free plan in the support window", () => {
        const html = panel(free, { onlySupporter: true });
        expect(html).not.toContain(">Free</h3>");
        expect(html).toContain("Own as many groups as you like, instead of 2");
        expect(html).toContain("Become a Supporter");
        expect(html).toContain("Send a gift");
        expect(panel(free)).not.toContain("instead of 2");
    });

    it("hides the gift card without a Payment Link and thanks gift givers", () => {
        expect(panel({ ...free, gift_url: null })).not.toContain("one-time gift");
        expect(panel(free, { checkoutReturn: "gift" })).toContain("Thank you so much for your gift!");
    });

    it("shows renewal, cancellation, failed payment and checkout return states for Supporters", () => {
        const html = panel(supporter, { checkoutReturn: "success" });
        expect(html).toMatch(/>Supporter<\/h3><span[^>]*>Current plan/);
        expect(html).toContain("Renews on 17 October 2027.");
        expect(html).toContain("€39 a year");
        expect(html).toContain("Manage billing");
        expect(html).toContain("You are now a Supporter.");
        expect(html).not.toContain("Become a Supporter");
        expect(panel({ ...supporter, subscription: { ...supporter.subscription!, cancel_at_period_end: true } })).toContain("You stay a Supporter until 17 October 2027.");
        expect(panel({ ...supporter, subscription: { ...supporter.subscription!, status: "past_due" } })).toContain("Your last payment failed");
        expect(panel(free, { checkoutReturn: "success" })).toContain("Waiting for Stripe to confirm");
        expect(panel(free, { checkoutReturn: "success", gaveUp: true })).toContain("refresh this page in a few minutes");
        expect(panel(free, { checkoutReturn: "cancelled" })).toContain("Nothing was charged");
    });

    it("calls the authenticated membership endpoints and surfaces the group limit message", async () => {
        const fetcher = vi.fn()
            .mockResolvedValueOnce(new Response(JSON.stringify(free)))
            .mockResolvedValueOnce(new Response(JSON.stringify({ url: "https://checkout.stripe.test" })))
            .mockResolvedValueOnce(new Response(JSON.stringify({ url: "https://billing.stripe.test" })))
            .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "Free accounts can own up to 2 groups." }), { status: 403 }));
        vi.stubGlobal("fetch", fetcher);
        expect(await fetchMembership("token")).toEqual(free);
        expect(await startMembershipCheckout("year", "token")).toBe("https://checkout.stripe.test");
        expect(fetcher).toHaveBeenCalledWith("/api/billing/checkout", expect.objectContaining({ method: "POST", body: JSON.stringify({ interval: "year" }) }));
        expect(await openBillingPortal("token")).toBe("https://billing.stripe.test");
        await expect(createGroup({ name: "Third" }, "token")).rejects.toThrow(new GroupLimitError("Free accounts can own up to 2 groups."));
    });
});
