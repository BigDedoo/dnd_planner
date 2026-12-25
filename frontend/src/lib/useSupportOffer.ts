import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";

import { fetchMembership, type Membership } from "@/services/api";

/** Payments are switched on, and this person is not a Supporter yet. */
export function canSupport({ billing_enabled, plan }: Pick<Membership, "billing_enabled" | "plan">): boolean {
    return billing_enabled && plan === "free";
}

// Every page has its own header. The last answer is kept so the button does not blink between pages.
let lastOffer: Membership | null = null;

/** What the "Support DnD Planner" window needs, or null when its button must stay hidden. */
export function useSupportOffer(isWanted: boolean): Membership | null {
    const { getToken, isLoaded } = useAuth();
    const [offer, setOffer] = useState(() => lastOffer);

    useEffect(() => {
        if (!isLoaded || !isWanted) return;
        let active = true;
        void getToken().then(fetchMembership).catch(() => null).then((membership) => {
            if (!active) return;
            lastOffer = membership && canSupport(membership) ? membership : null;
            setOffer(lastOffer);
        });
        return () => { active = false; };
    }, [getToken, isLoaded, isWanted]);

    return isWanted ? offer : null;
}
