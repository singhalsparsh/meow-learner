import Link from "next/link";
import { Mochi } from "@/components/mascot/Mochi";

export default function AppNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-24 text-center">
      <Mochi variant="peek" size={80} className="text-accent" />
      <h1 className="font-heading text-2xl font-semibold">This page wandered off</h1>
      <p className="max-w-md text-muted-foreground">
        The problem or page you&apos;re after doesn&apos;t exist.
      </p>
      <Link href="/learn" className="text-accent hover:underline">
        Back to problems
      </Link>
    </div>
  );
}
