import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

/**
 * Syntax highlighting mapped onto the app palette (globals.css tokens) so the
 * editor reads as a real code editor instead of a wall of uniform white.
 * Tuned for the dark surface: keywords accent, strings green, numbers primary,
 * comments muted italic, plain identifiers foreground.
 */
export const SYNTAX = syntaxHighlighting(
  HighlightStyle.define([
    { tag: t.keyword, color: "var(--accent)", fontWeight: "500" },
    { tag: t.operator, color: "var(--primary)" },
    { tag: t.operatorKeyword, color: "var(--primary)" },
    {
      tag: [t.name, t.deleted, t.character, t.propertyName, t.macroName],
      color: "var(--foreground)",
    },
    {
      tag: [t.function(t.variableName), t.labelName],
      color: "var(--primary)",
    },
    {
      tag: [t.color, t.constant(t.name), t.standard(t.name)],
      color: "var(--primary)",
    },
    {
      tag: [t.definition(t.name), t.separator],
      color: "var(--foreground)",
    },
    {
      tag: [t.typeName, t.className, t.number, t.changed, t.annotation, t.modifier, t.self, t.namespace],
      color: "var(--primary)",
    },
    {
      tag: [t.url, t.escape, t.regexp, t.link, t.special(t.string)],
      color: "var(--primary)",
    },
    {
      tag: [t.meta, t.comment],
      color: "var(--muted-foreground)",
      fontStyle: "italic",
    },
    { tag: t.string, color: "var(--success)" },
    { tag: t.inserted, color: "var(--success)" },
    { tag: t.processingInstruction, color: "var(--success)" },
    { tag: [t.atom, t.bool, t.special(t.variableName)], color: "var(--primary)" },
    { tag: t.strong, fontWeight: "bold" },
    { tag: t.emphasis, fontStyle: "italic" },
    { tag: t.strikethrough, textDecoration: "line-through" },
    { tag: t.link, textDecoration: "underline" },
    { tag: t.heading, fontWeight: "bold", color: "var(--text)" },
    { tag: t.invalid, color: "#ff7b72" },
  ]),
);
