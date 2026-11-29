import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Header } from "@/components/layout/Header";
import { OfflineBanner } from "@/components/layout/OfflineBanner";

/**
 * Authenticated app shell. ClerkProvider lives ONLY here (and in the auth
 * layout) so the marketing route group ships zero Clerk JS.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <TooltipProvider delayDuration={200}>
        <div className="flex min-h-dvh flex-col">
          <OfflineBanner />
          <Header />
          <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-8 sm:px-6">
            {children}
          </main>
        </div>
      </TooltipProvider>
    </ClerkProvider>
  );
}
