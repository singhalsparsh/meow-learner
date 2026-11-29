"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Panel,
  PanelGroup,
  PanelResizeHandle,
  type ImperativePanelGroupHandle,
  type ImperativePanelHandle,
} from "react-resizable-panels";
import { Mochi } from "@/components/mascot/Mochi";
import { useSessionStore } from "@/stores/session";
import type { Question } from "@/lib/content/schema";
import { ProblemPane } from "./ProblemPane";
import { TutorPane } from "./TutorPane";
import { GuidedTutor } from "./GuidedTutor";
import { normalizeSizes, type PaneConstraint } from "@/lib/workspace/pane-sizes";

const EditorPane = dynamic(() => import("./EditorPane").then((m) => m.EditorPane), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-surface" />,
});

interface WorkspaceShellProps {
  question: Question;
}

const TRIPLE_CONSTRAINTS: ReadonlyArray<PaneConstraint> = [
  { min: 18, max: 42 },
  { min: 30 },
  { min: 20, max: 40 },
];

const DEFAULT_LAYOUT = [26, 46, 28] as const;

type Mode = "tri" | "dual" | "single";
type TabId = "problem" | "editor" | "tutor";

function useMode(): Mode {
  const [mode, setMode] = useState<Mode>("tri");
  useEffect(() => {
    const mqlXl = window.matchMedia("(min-width: 1280px)");
    const mqlMd = window.matchMedia("(min-width: 1024px)");
    const update = () => {
      if (mqlXl.matches) setMode("tri");
      else if (mqlMd.matches) setMode("dual");
      else setMode("single");
    };
    update();
    mqlXl.addEventListener("change", update);
    mqlMd.addEventListener("change", update);
    return () => {
      mqlXl.removeEventListener("change", update);
      mqlMd.removeEventListener("change", update);
    };
  }, []);
  return mode;
}

function ResizeHandle({
  label,
  onReset,
  onHome,
  onEnd,
  onToggleSelection,
}: {
  label: string;
  onReset: () => void;
  onHome: () => void;
  onEnd: () => void;
  onToggleSelection: (active: boolean) => void;
}) {
  return (
    <PanelResizeHandle
      aria-label={label}
      onDoubleClick={onReset}
      onDragging={onToggleSelection}
      onKeyDown={(event) => {
        if (event.key === "Home") {
          event.preventDefault();
          onHome();
        } else if (event.key === "End") {
          event.preventDefault();
          onEnd();
        }
      }}
      className="group relative flex w-2 shrink-0 items-center justify-center bg-transparent outline-none data-[resize-handle-active]:bg-accent/20 focus-visible:bg-accent/20"
    >
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-transparent transition-colors group-hover:bg-accent/40 group-data-[resize-handle-active]:bg-accent" />
      {/* centred grip: three vertical dots, visible on hover/drag/focus */}
      <span className="flex flex-col gap-0.5 rounded bg-transparent px-0.5 py-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[resize-handle-active]:opacity-100">
        <span className="size-0.5 rounded-full bg-muted" />
        <span className="size-0.5 rounded-full bg-muted" />
        <span className="size-0.5 rounded-full bg-muted" />
      </span>
      <span className="absolute inset-y-0 left-1/2 w-4 -translate-x-1/2 bg-transparent" />
    </PanelResizeHandle>
  );
}

function Rail({ side, onOpen }: { side: "left" | "right"; onOpen: () => void }) {
  return (
    <div
      className={
        "flex w-10 shrink-0 flex-col items-center justify-start border-border bg-surface pt-3 " +
        (side === "left" ? "border-r" : "order-last border-l")
      }
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Reopen ${side === "left" ? "problem" : "tutor"} pane`}
        className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
      >
        <Mochi variant={side === "left" ? "peek" : "curl"} size={22} />
      </button>
    </div>
  );
}

export function WorkspaceShell({ question }: WorkspaceShellProps) {
  const mode = useMode();
  const [tab, setTab] = useState<TabId>("editor");
  const [fullscreen, setFullscreen] = useState(false);
  const tutorOpen = useSessionStore((state) => state.tutorOpen);
  const setTutorOpen = useSessionStore((state) => state.setTutorOpen);
  const tutorRequestId = useSessionStore((state) => state.tutorRequestId);

  const groupRef = useRef<ImperativePanelGroupHandle | null>(null);
  const problemRef = useRef<ImperativePanelHandle | null>(null);
  const tutorRef = useRef<ImperativePanelHandle | null>(null);
  const [problemCollapsed, setProblemCollapsed] = useState(false);
  const [tutorCollapsed, setTutorCollapsed] = useState(false);

  const toggleSelection = useCallback((active: boolean) => {
    document.body.classList.toggle("meow-resizing", active);
  }, []);

  const resetToDefaults = useCallback(() => {
    const layout = normalizeSizes([...DEFAULT_LAYOUT], TRIPLE_CONSTRAINTS);
    groupRef.current?.setLayout(layout);
  }, []);

  const setToHome = useCallback(() => {
    const layout = TRIPLE_CONSTRAINTS.map((constraint) => constraint.min ?? 0);
    groupRef.current?.setLayout(normalizeSizes(layout, TRIPLE_CONSTRAINTS));
  }, []);

  const setToEnd = useCallback(() => {
    const layout = TRIPLE_CONSTRAINTS.map((constraint) => constraint.max ?? 100);
    groupRef.current?.setLayout(normalizeSizes(layout, TRIPLE_CONSTRAINTS));
  }, []);

  const toggleFullscreen = useCallback(() => {
    setFullscreen((value) => !value);
  }, []);

  useEffect(() => {
    if (mode !== "tri" || !groupRef.current) return;
    if (fullscreen) {
      problemRef.current?.collapse();
      tutorRef.current?.collapse();
    } else {
      resetToDefaults();
    }
  }, [fullscreen, mode, resetToDefaults]);

  // Esc restores the layout when fullscreen.
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  // AI tab / tutor requests: expand tutor pane in tri mode, open sheet elsewhere.
  useEffect(() => {
    if (tutorRequestId === 0) return;
    if (mode === "tri") {
      tutorRef.current?.expand();
    } else {
      setTutorOpen(true);
    }
  }, [tutorRequestId, mode, setTutorOpen]);

  const problemContent = <ProblemPane question={question} />;
  const editorContent = <EditorPane question={question} fullscreen={fullscreen} onToggleFullscreen={toggleFullscreen} />;
  const tutorContent = question.voiceReady ? (
    <GuidedTutor question={question} />
  ) : (
    <TutorPane question={question} />
  );

  if (mode === "single") {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex h-11 shrink-0 items-center gap-1 border-b border-border bg-surface px-3">
          {(
            [
              ["problem", "Problem"],
              ["editor", "Code"],
              ["tutor", "Tutor"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={
                "rounded-md px-3 py-1 text-[13px] transition-colors " +
                (tab === id
                  ? "bg-surface-2 text-foreground"
                  : "text-muted-foreground hover:text-foreground")
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          {tab === "problem" ? problemContent : tab === "editor" ? editorContent : tutorContent}
        </div>
      </div>
    );
  }

  if (mode === "dual") {
    return (
      <div className="relative flex h-full w-full overflow-hidden">
        <PanelGroup
          direction="horizontal"
          autoSaveId="ml.workspace.v1.dual"
          className="flex h-full w-full"
        >
          <Panel id="problem" defaultSize={30} minSize={20} maxSize={40} collapsible collapsedSize={0}>
            {problemContent}
          </Panel>
          <ResizeHandle
            label="Resize problem/editor"
            onReset={resetToDefaults}
            onHome={setToHome}
            onEnd={setToEnd}
            onToggleSelection={toggleSelection}
          />
          <Panel id="editor" defaultSize={70} minSize={45}>
            {editorContent}
          </Panel>
        </PanelGroup>

        {tutorOpen && (
          <>
            <button
              type="button"
              aria-label="Close tutor pane"
              onClick={() => setTutorOpen(false)}
              className="absolute inset-0 z-20 bg-black/40"
            />
            <aside className="absolute inset-y-0 right-0 z-30 w-[320px] border-l border-border bg-surface shadow-xl">
              {tutorContent}
            </aside>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full w-full overflow-hidden">
      {problemCollapsed && <Rail side="left" onOpen={() => problemRef.current?.expand()} />}
      <PanelGroup
        ref={groupRef}
        direction="horizontal"
        autoSaveId="ml.workspace.v1"
        keyboardResizeBy={2}
        className="flex h-full w-full"
      >
        <Panel
          ref={problemRef}
          id="problem"
          defaultSize={26}
          minSize={18}
          maxSize={42}
          collapsible
          collapsedSize={0}
          onCollapse={() => setProblemCollapsed(true)}
          onExpand={() => setProblemCollapsed(false)}
        >
          {problemContent}
        </Panel>

        <ResizeHandle
          label="Resize problem/editor"
          onReset={resetToDefaults}
          onHome={setToHome}
          onEnd={setToEnd}
          onToggleSelection={toggleSelection}
        />

        <Panel id="editor" defaultSize={46} minSize={30}>
          {editorContent}
        </Panel>

        <ResizeHandle
          label="Resize editor/tutor"
          onReset={resetToDefaults}
          onHome={setToHome}
          onEnd={setToEnd}
          onToggleSelection={toggleSelection}
        />

        <Panel
          ref={tutorRef}
          id="tutor"
          defaultSize={28}
          minSize={20}
          maxSize={40}
          collapsible
          collapsedSize={0}
          onCollapse={() => setTutorCollapsed(true)}
          onExpand={() => setTutorCollapsed(false)}
        >
          {tutorContent}
        </Panel>
      </PanelGroup>
      {tutorCollapsed && <Rail side="right" onOpen={() => tutorRef.current?.expand()} />}
    </div>
  );
}
