import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import "./globals.css";
import TermsNavigation from "@/components/TermsNavigation";
import { themeScript } from "@/lib/theme";

export const metadata: Metadata = {
  title: "DnD Planner",
  description: "Dungeons & Dragons Group Availability Planner",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        <ClerkProvider telemetry={false}>
          <TermsNavigation />
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
