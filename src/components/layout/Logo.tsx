import Link from "next/link";
import { Mochi } from "@/components/mascot/Mochi";

export function Logo() {
  return (
    <Link href="/" className="inline-flex items-center gap-2 text-foreground">
      <Mochi variant="happy" size={32} />
      <span className="font-heading text-lg font-semibold tracking-tight">
        Meow Learners
      </span>
    </Link>
  );
}
