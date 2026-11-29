import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Header } from "@/components/layout/Header";

/**
 * Marketing route group (homepage). The app Header sits on top so the main
 * navigation is visible everywhere; ClerkProvider is required here for the
 * UserButton, and TooltipProvider for the header's tooltip badges.
 */
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <TooltipProvider delayDuration={200}>
        <div className="flex min-h-dvh flex-col">
          <Header />
          <main className="flex-1">{children}</main>
        </div>
      </TooltipProvider>
    </ClerkProvider>
  );
}
