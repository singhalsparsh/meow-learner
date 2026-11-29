"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { EditorState, Compartment } from "@codemirror/state";
import {
  EditorView,
  keymap,
  lineNumbers,
  drawSelection,
  dropCursor,
  rectangularSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  placeholder,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { bracketMatching, indentOnInput, indentUnit } from "@codemirror/language";
import { python } from "@codemirror/lang-python";
import { cpp } from "@codemirror/lang-cpp";
import { THEME } from "./theme";
import { SYNTAX } from "./syntax";
import type { Lang } from "@/lib/runtime/types";

const langCompartment = new Compartment();
const readOnlyCompartment = new Compartment();

function languageExtension(language: Lang) {
  return language === "python" ? python() : cpp();
}

const PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["(", ")"],
  ["[", "]"],
  ["{", "}"],
  ['"', '"'],
  ["'", "'"],
];

/**
 * Minimal auto-close: typing an opening bracket inserts the matching closer and
 * leaves the cursor between them. (The full closeBrackets extension ships in
 * @codemirror/autocomplete, which we deliberately don't install.)
 */
const closeBracketsBindings: Array<{ key: string; run: (view: EditorView) => boolean }> =
  PAIRS.map(([open, close]) => ({
    key: open,
    run: (view: EditorView) => {
      const { from } = view.state.selection.main;
      view.dispatch({
        changes: { from, insert: open + close },
        selection: { anchor: from + 1 },
      });
      return true;
    },
  }));

export interface CodeEditorProps {
  value: string;
  language: Lang;
  onChange: (next: string) => void;
  onRun?: () => void;
  onSave?: () => void;
  onAskSelection?: (text: string) => void;
  readOnly?: boolean;
  placeholderText?: string;
  fontSize?: number;
}

/**
 * CodeMirror 6 editor (Phase 2A spec). Client-only, lazy-loaded via
 * next/dynamic in the workspace. No autocomplete popups, no linting, no extra
 * folding; the theme comes from src/components/editor/theme.ts.
 *
 * - Ctrl/Cmd+Enter → onRun (the seam 2B plugs into, today wired to the judge).
 * - Ctrl/Cmd+S → prevent browser save dialog + onSave (flush immediately).
 * - readOnly is honored but the workspace never passes it.
 */
export function CodeEditor({
  value,
  language,
  onChange,
  onRun,
  onSave,
  onAskSelection,
  readOnly = false,
  placeholderText,
  fontSize = 13.5,
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onRunRef = useRef(onRun);
  const onSaveRef = useRef(onSave);
  const onAskSelectionRef = useRef(onAskSelection);
  const [selectedText, setSelectedText] = useState("");

  useEffect(() => {
    onRunRef.current = onRun;
    onSaveRef.current = onSave;
    onAskSelectionRef.current = onAskSelection;
  }, [onRun, onSave, onAskSelection]);

  // The editor (and its full extension list) is created once, on mount. The
  // keymap handlers touch the handler refs only at key time, never during
  // render, and language/readOnly changes reconfigure their compartments.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        dropCursor(),
        rectangularSelection(),
        history(),
        bracketMatching(),
        indentOnInput(),
        indentUnit.of("    "),
        EditorState.tabSize.of(4),
        highlightSelectionMatches(),
        placeholder(placeholderText ?? ""),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          ...closeBracketsBindings,
          indentWithTab,
          {
            key: "Mod-Enter",
            run: () => {
              onRunRef.current?.();
              return true;
            },
          },
          {
            key: "Mod-s",
            preventDefault: true,
            run: () => {
              onSaveRef.current?.();
              return true;
            },
          },
        ]),
        THEME,
        SYNTAX,
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !readOnly) {
            onChange(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const sel = update.state.selection.main;
            setSelectedText(sel.empty ? "" : update.state.sliceDoc(sel.from, sel.to));
          }
        }),
        langCompartment.of(languageExtension(language)),
        readOnlyCompartment.of(EditorState.readOnly.of(readOnly)),
      ],
    });
    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: langCompartment.reconfigure(languageExtension(language)),
    });
  }, [language]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: readOnlyCompartment.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    }
  }, [value]);

  return (
    <div className="h-full p-3">
      <div className="relative h-full overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <div
          ref={hostRef}
          className="h-full"
          aria-label="Code editor"
          style={{ "--cm-font-size": `${fontSize}px` } as CSSProperties}
        />
        {selectedText && onAskSelection && (
          <button
            type="button"
            onClick={() => onAskSelection(selectedText)}
            data-ask-mochi
            className="absolute right-3 top-3 z-10 rounded-lg border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm transition-colors hover:bg-accent/15"
          >
            Ask Mochi
          </button>
        )}
      </div>
    </div>
  );
}
