import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";

/**
 * Standalone auth shell — ClerkProvider wraps only /sign-in and /sign-up so
 * the marketing group never loads Clerk's client JS.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <div className="flex min-h-dvh items-center justify-center bg-background px-4">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </ClerkProvider>
  );
}
