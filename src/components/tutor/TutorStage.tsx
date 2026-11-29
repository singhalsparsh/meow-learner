import { Mochi } from "@/components/mascot/Mochi";

/**
 * Placeholder for the Phase 3 tutor. Presentational only — disabled this
 * phase, with an honest note that the tutor arrives in a later update.
 */
export function TutorStage() {
  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <div className="flex items-start gap-3">
        <Mochi variant="curl" size={44} className="mt-1 shrink-0 text-accent" />
        <div>
          <p className="font-heading font-semibold">Mochi is waking up</p>
          <p className="mt-1 text-sm text-muted-foreground">
            The tutor arrives in the next update.
          </p>
        </div>
      </div>
    </div>
  );
}
