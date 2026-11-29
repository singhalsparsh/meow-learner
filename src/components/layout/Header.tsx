"use client";

import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { useSessionStore } from "@/stores/session";
import { Logo } from "./Logo";
import { LocalBadge } from "./LocalBadge";

export function Header() {
  const xp = useSessionStore((state) => state.xp);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[1120px] items-center gap-4 px-4 py-3 sm:px-6">
        <Logo />
        <nav className="ml-auto flex items-center gap-5 text-sm text-muted-foreground">
          <Link href="/" className="hover:text-foreground">
            Home
          </Link>
          <Link href="/learn" className="hover:text-foreground">
            Learn
          </Link>
        </nav>
        <span className="rounded-full border border-border bg-surface-2 px-3 py-1 text-sm font-medium text-accent" title="XP">
          🐾 {xp}
        </span>
        <LocalBadge />
        <UserButton />
      </div>
    </header>
  );
}
