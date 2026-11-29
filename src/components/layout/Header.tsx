"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import { useSessionStore } from "@/stores/session";
import { Logo } from "./Logo";
import { LocalBadge } from "./LocalBadge";
import { Mochi } from "@/components/mascot/Mochi";
import { SessionChip } from "@/components/workspace/SessionChip";

export function Header() {
  const xp = useSessionStore((state) => state.xp);
  const tutorOpen = useSessionStore((state) => state.tutorOpen);
  const setTutorOpen = useSessionStore((state) => state.setTutorOpen);
  const pathname = usePathname();
  const isWorkspace = /^\/learn\/[^/]+$/.test(pathname ?? "");

  return (
    <header className="sticky top-0 z-40 h-14 shrink-0 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-full w-full max-w-[1120px] items-center gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="ml-auto flex items-center gap-5 text-sm text-muted-foreground">
          <Link href="/" className="hover:text-foreground">
            Home
          </Link>
          <Link href="/learn" className="hover:text-foreground">
            Learn
          </Link>
        </nav>
        {/* Tablet-only tutor slide-over toggle (1024–1279px) */}
        <button
          type="button"
          onClick={() => setTutorOpen(!tutorOpen)}
          aria-expanded={tutorOpen}
          aria-label="Toggle tutor panel"
          className="hidden items-center justify-center rounded-lg border border-border bg-surface-2 p-1.5 text-muted-foreground transition-colors hover:text-foreground lg:flex xl:hidden"
        >
          <Mochi variant="curl" size={20} />
        </button>
        {isWorkspace && <SessionChip />}
        <span className="rounded-full border border-border bg-surface-2 px-3 py-1 text-sm font-medium text-accent" title="XP">
          🐾 {xp}
        </span>
        <LocalBadge />
        <UserButton />
      </div>
    </header>
  );
}
