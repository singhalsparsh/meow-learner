import type { Lang } from "./types";
import type { Question } from "@/lib/content/schema";
import { buildLeetDriver } from "./harness";

export interface PrepareOptions {
  mode?: "raw" | "leetcode";
  question?: Question;
}

/**
 * Pre-compile source normalization:
 * - C++ gets common headers + `using namespace std;` when the student didn't
 *   add them (a frequent source of confusing compile errors).
 * - C gets stdio/stdlib when no include is present.
 */
export function prepareSource(lang: Lang, source: string, opts?: PrepareOptions): string {
  let normalized = source;

  if (lang === "cpp") {
    const hasInclude = /#include/.test(source);
    const hasUsing = /using namespace std/.test(source);

    if (!hasInclude && !hasUsing) {
      normalized = "#include <bits/stdc++.h>\nusing namespace std;\n" + source;
    } else if (!hasUsing) {
      normalized = source.replace(/(#include[^\n]*\n)+/, (m) => m + "\nusing namespace std;\n");
    } else if (!hasInclude) {
      normalized = "#include <bits/stdc++.h>\n" + source;
    }
  } else if (lang === "c") {
    normalized = /#include/.test(source)
      ? source
      : "#include <stdio.h>\n#include <stdlib.h>\n" + source;
  }

  const harnessSlot = opts?.mode === "leetcode" ? "leetcode" : "raw";
  const harnessPair = opts?.question?.harness?.[harnessSlot];
  const harnessTemplate = lang === "cpp" ? harnessPair?.cpp : lang === "c" ? harnessPair?.c : undefined;
  if (harnessTemplate && harnessTemplate.includes("{{USER_CODE}}")) {
    return harnessTemplate.replace(/\{\{USER_CODE\}\}/g, normalized);
  }

  if (opts?.mode === "leetcode" && opts.question) {
    const driver = buildLeetDriver(opts.question, lang);
    if (driver) normalized = normalized + "\n" + driver;
  }

  return normalized;
}
