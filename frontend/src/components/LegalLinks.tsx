import Link from "next/link";
import { legalLinks } from "@/lib/legal";

export default function LegalLinks() {
    return (
        <nav aria-label="Legal information" className="legal-links">
            {legalLinks.map(([href, title]) => <Link key={href} href={href}>{title}</Link>)}
        </nav>
    );
}
