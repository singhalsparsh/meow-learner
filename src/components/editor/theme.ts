import { EditorView } from "@codemirror/view";

/**
 * CodeMirror theme built from our design tokens (src/app/globals.css).
 * Reads as a quiet code editor, not a textarea: no rounded bubbles, no resize
 * handle, no browser outline, 2px accent caret, translucent accent selection,
 * accent underline for matching brackets.
 */
export const THEME = EditorView.theme(
  {
    "&": {
      backgroundColor: "var(--surface)",
      color: "var(--text)",
      height: "100%",
      fontSize: "14px",
      fontSmoothing: "antialiased",
      textRendering: "optimizeLegibility",
    },
    "&.cm-focused": {
      outline: "none",
    },
    ".cm-content": {
      caretColor: "var(--accent)",
      color: "var(--text)",
      fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, monospace)",
      fontSize: "var(--cm-font-size, 13.5px)",
      lineHeight: "1.75",
      padding: "14px 10px 18px",
    },
    ".cm-placeholder": {
      color: "color-mix(in srgb, var(--muted-foreground) 75%, var(--bg))",
    },
    ".cm-cursor": {
      borderLeftColor: "var(--accent)",
      borderLeftWidth: "2px",
    },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
      backgroundColor: "color-mix(in srgb, var(--accent) 25%, transparent)",
      borderRadius: "2px",
    },
    ".cm-gutters": {
      backgroundColor: "var(--surface)",
      color: "var(--muted)",
      border: "none",
      borderRight: "1px solid var(--border)",
    },
    ".cm-lineNumbers .cm-gutterElement": {
      padding: "0 10px 0 18px",
      minWidth: "44px",
      color: "color-mix(in srgb, var(--muted) 70%, transparent)",
    },
    ".cm-activeLine": {
      backgroundColor: "color-mix(in srgb, var(--surface-2) 48%, transparent)",
      transition: "background-color 120ms ease",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "var(--surface-2)",
      color: "var(--text)",
    },
    ".cm-matchingBracket, .cm-nonmatchingBracket": {
      backgroundColor: "color-mix(in srgb, var(--accent) 20%, transparent)",
      outline: "1px solid var(--accent)",
      borderRadius: "2px",
    },
    ".cm-searchMatch": {
      backgroundColor: "color-mix(in srgb, var(--accent) 40%, transparent)",
      outline: "1px solid var(--accent)",
    },
    ".cm-searchMatch-selected": {
      backgroundColor: "var(--accent)",
      color: "var(--bg)",
    },
    ".cm-tooltip": {
      backgroundColor: "var(--surface-2)",
      border: "1px solid var(--border)",
      color: "var(--text)",
      borderRadius: "8px",
      boxShadow: "0 4px 16px rgb(0 0 0 / 0.25)",
    },
    ".cm-tooltip input": {
      backgroundColor: "var(--surface)",
      border: "1px solid var(--border)",
      color: "var(--text)",
      borderRadius: "6px",
      padding: "4px 6px",
      fontSize: "13px",
    },
    ".cm-tooltip button": {
      backgroundColor: "var(--surface-2)",
      border: "1px solid var(--border)",
      color: "var(--text)",
      borderRadius: "6px",
      padding: "2px 8px",
      fontSize: "12px",
      cursor: "pointer",
    },
    ".cm-tooltip button:hover": {
      backgroundColor: "color-mix(in srgb, var(--accent) 20%, transparent)",
    },
    ".cm-foldGutter": {
      opacity: "0.6",
    },
  },
  { dark: true },
);
