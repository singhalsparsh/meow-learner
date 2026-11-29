import type { Question } from "@/lib/content/schema";
import type { Lang } from "./types";

/**
 * Phase 5 function harness: wraps a student's LeetCode-style `class Solution`
 * (or C functions) with a stdin-driven main that matches the canonical
 * signature of each question, so class-only submissions can be judged.
 */
export function buildLeetDriver(question: Question, lang: Lang): string {
  const slug = question.slug;

  if (lang === "cpp") {
    if (slug === "two-sum") {
      return `
int main() {
  ios::sync_with_stdio(false); cin.tie(nullptr);
  int n, target; cin >> n;
  vector<int> nums(n); for (int& x : nums) cin >> x;
  cin >> target;
  Solution sol;
  auto res = sol.twoSum(nums, target);
  for (size_t i = 0; i < res.size(); i++) { if (i) cout << " "; cout << res[i]; }
  cout << "\\n";
}`;
    }
    if (slug === "reverse-string") {
      return `
int main() {
  ios::sync_with_stdio(false); cin.tie(nullptr);
  string s; getline(cin, s);
  vector<char> v(s.begin(), s.end());
  Solution sol; sol.reverseString(v);
  for (char c : v) cout << c;
  cout << "\\n";
}`;
    }
    if (slug === "max-subarray") {
      return `
int main() {
  ios::sync_with_stdio(false); cin.tie(nullptr);
  int n; cin >> n;
  vector<int> nums(n); for (int& x : nums) cin >> x;
  Solution sol; cout << sol.maxSubArray(nums) << "\\n";
}`;
    }
    return "";
  }

  if (lang === "c") {
    if (slug === "two-sum") {
      return `
int main() {
  int n, target; scanf("%d", &n);
  int* nums = (int*)malloc(sizeof(int) * n);
  for (int i = 0; i < n; i++) scanf("%d", &nums[i]);
  scanf("%d", &target);
  int sz = 0; int* res = twoSum(nums, n, target, &sz);
  for (int i = 0; i < sz; i++) { if (i) printf(" "); printf("%d", res[i]); }
  printf("\\n"); free(res); free(nums); return 0;
}`;
    }
    if (slug === "reverse-string") {
      return `
int main() {
  char s[10000]; fgets(s, sizeof(s), stdin);
  size_t len = strlen(s);
  while (len && (s[len - 1] == '\\n' || s[len - 1] == '\\r')) s[--len] = 0;
  reverseString(s, (int)len);
  printf("%s\\n", s); return 0;
}`;
    }
    if (slug === "max-subarray") {
      return `
int main() {
  int n; scanf("%d", &n);
  int* nums = (int*)malloc(sizeof(int) * n);
  for (int i = 0; i < n; i++) scanf("%d", &nums[i]);
  printf("%d\\n", maxSubArray(nums, n)); free(nums); return 0;
}`;
    }
    return "";
  }

  return "";
}
