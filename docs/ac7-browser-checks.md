# AC7 — browser-console check snippets

Server must be running with the production build (`pnpm start`), e.g. `http://127.0.0.1:3000`.

## 1. Signed out (fresh/incognito profile, not signed in)

Open DevTools → Console on any page of the app and run:

```js
// Expect: 401 {"ok":false,"reason":"unauthorized"}
const pushRes = await fetch("http://127.0.0.1:3000/api/sync/push", {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ progress: [] }),
});
console.log("push status:", pushRes.status, await pushRes.json());
```

```js
// Expect: 401 {"ok":false,"reason":"unauthorized"}
const pullRes = await fetch("http://127.0.0.1:3000/api/sync/pull", {
  credentials: "include",
});
console.log("pull status:", pullRes.status, await pullRes.json());
```

## 2. Signed in

Sign in through the UI (Clerk), then open DevTools → Console and run:

```js
// Expect: 200 {"ok":true,"serverTime":"..."}
const pushRes = await fetch("http://127.0.0.1:3000/api/sync/push", {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    progress: [{
      userId: "<your clerk user id>",
      questionId: "two-sum",
      state: "learning",
      bestVerdict: "accepted",
      attemptsCount: 1,
      hintsUsed: 0,
      lastAttemptAt: null,
      updatedAt: Date.now(),
      xp: 0,
    }],
    attempts: [{
      userId: "<your clerk user id>",
      questionId: "two-sum",
      lang: "python",
      verdict: "accepted",
      codeHash: "sha256-of-code",
      durationMs: 1234,
      createdAt: Date.now(),
    }],
  }),
});
console.log("push status:", pushRes.status, await pushRes.json());
```

```js
// Expect: 200 {"ok":true,"progress":[...],"attempts":[...],"serverTime":"..."}
const pullRes = await fetch("http://127.0.0.1:3000/api/sync/pull", {
  credentials: "include",
});
const pullBody = await pullRes.json();
console.log("pull status:", pullRes.status, "progress rows:", pullBody.progress.length, "attempt rows:", pullBody.attempts.length);
```

```js
// Expect: 400 {"ok":false,"reason":"invalid_body"} (999 progress rows > 50)
const bigRes = await fetch("http://127.0.0.1:3000/api/sync/push", {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    progress: Array.from({ length: 999 }, (_, i) => ({
      userId: "<your clerk user id>",
      questionId: "two-sum",
      state: "not_started",
      bestVerdict: null,
      attemptsCount: 0,
      hintsUsed: 0,
      lastAttemptAt: null,
      updatedAt: Date.now() + i,
      xp: 0,
    })),
  }),
});
console.log("oversized push status:", bigRes.status, await bigRes.json());
```

## 3. What to verify (AC6 crosses with AC7)

After the signed-in push (200), check the DB (via `pnpm db:studio` or the check script):

- `users` has exactly one row for your Clerk user id.
- `progress` has one `two-sum` row (userId = your Clerk id).
- `attempts` has one row.
- Run the same push snippet **again** → still 200, and row counts stay the same (no duplicates, `attemptsCount` takes the max).

> AC7 is NOT considered PASS from the unauthenticated half alone. The 401/400
> unauthenticated probes were verified with curl during the build; the signed-in
> half above must be run in the browser and confirmed.
