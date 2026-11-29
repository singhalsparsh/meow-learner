import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Header } from "@/components/layout/Header";
import { OfflineBanner } from "@/components/layout/OfflineBanner";
import { ServiceWorkerRegister } from "@/components/workspace/ServiceWorkerRegister";

/**
 * Authenticated app shell. ClerkProvider lives ONLY here (and in the auth
 * layout) so the marketing route group ships zero Clerk JS.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <TooltipProvider delayDuration={200}>
        <div className="flex h-dvh flex-col overflow-hidden">
          <ServiceWorkerRegister />
          <OfflineBanner />
          <Header />
          <main className="flex min-h-0 flex-1 overflow-hidden">{children}</main>
        </div>
      </TooltipProvider>
    </ClerkProvider>
  );
}
