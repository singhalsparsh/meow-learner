"use client";

export type ConsoleTab = "testcases" | "output";

const TABS: ReadonlyArray<{ id: ConsoleTab; label: string }> = [
  { id: "testcases", label: "Test Cases" },
  { id: "output", label: "Output" },
];

/**
 * Shared Test Cases / Output tab header. Used by both the Tests card and the
 * editor console dock so the tabs read identically (no duplication).
 */
export function TestTabs({
  active,
  onChange,
  right,
}: {
  active: ConsoleTab;
  onChange: (tab: ConsoleTab) => void;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-1 border-b border-border px-3">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={
            "relative px-2 py-2 text-[13px] transition-colors " +
            (active === tab.id
              ? "text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-accent"
              : "text-muted-foreground hover:text-foreground")
          }
        >
          {tab.label}
        </button>
      ))}
      {right && <div className="ml-auto flex items-center gap-2">{right}</div>}
    </div>
  );
}
