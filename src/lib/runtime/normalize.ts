import type { Lang } from "./types";

/**
 * Pre-compile source normalization:
 * - C++ gets common headers + `using namespace std;` when the student didn't
 *   add them (a frequent source of confusing compile errors).
 * - C gets stdio/stdlib when no include is present.
 */
export function prepareSource(lang: Lang, source: string): string {
  if (lang === "cpp") {
    const hasInclude = /#include/.test(source);
    const hasUsing = /using namespace std/.test(source);

    if (!hasInclude && !hasUsing) {
      return "#include <bits/stdc++.h>\nusing namespace std;\n" + source;
    }
    if (!hasUsing) {
      return source.replace(/(#include[^\n]*\n)+/, (m) => m + "\nusing namespace std;\n");
    }
    if (!hasInclude) {
      return "#include <bits/stdc++.h>\n" + source;
    }
    return source;
  }

  if (lang === "c") {
    return /#include/.test(source)
      ? source
      : "#include <stdio.h>\n#include <stdlib.h>\n" + source;
  }

  return source;
}
