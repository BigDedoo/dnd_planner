import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";

import { fetchMembership, type Membership } from "@/services/api";

/** Payments are switched on, and this person is not a Supporter yet. */
export function canSupport({ billing_enabled, plan }: Pick<Membership, "billing_enabled" | "plan">): boolean {
    return billing_enabled && plan === "free";
}

// Every page has its own header. The last answer is kept so the button does not blink between pages.
let lastAnswer = false;

/** Whether to show the button that leads to the Supporter plan. It stays hidden if the answer cannot be loaded. */
export function useCanSupport(isWanted: boolean): boolean {
    const { getToken, isLoaded } = useAuth();
    const [answer, setAnswer] = useState(() => lastAnswer);

    useEffect(() => {
        if (!isLoaded || !isWanted) return;
        let active = true;
        void getToken().then(fetchMembership).then(canSupport).catch(() => false).then((latest) => {
            if (!active) return;
            lastAnswer = latest;
            setAnswer(latest);
        });
        return () => { active = false; };
    }, [getToken, isLoaded, isWanted]);

    return isWanted && answer;
}
