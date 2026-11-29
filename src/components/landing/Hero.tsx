import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Mochi } from "@/components/mascot/Mochi";

export function Hero() {
  return (
    <section className="relative border-b border-border">
      <div className="mx-auto grid w-full max-w-[1120px] gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center lg:py-24">
        <div>
          <Badge variant="outline" className="mb-5 border-border px-3 py-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Speaks out loud · Runs in your browser · Nothing leaves your device
          </Badge>
          <h1 className="text-4xl font-semibold leading-tight sm:text-5xl">
            Learn to code{" "}
            <em className="italic text-accent">by talking it through.</em>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Mochi, a small cat tutor, asks you questions while you solve real problems in a real
            editor, against real tests — and never hands you the answer.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button asChild size="lg">
              <Link href="/sign-in">Start learning free</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <a href="#how">See how it works</a>
            </Button>
          </div>
          <p className="mt-6 text-sm text-muted-foreground">
            First three lessons free. No card. No downloads you didn&apos;t ask for.
          </p>
        </div>

        <div aria-hidden="true" className="pointer-events-none select-none">
          <div className="rounded-2xl border border-border bg-surface p-6">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <span className="font-heading text-sm font-semibold">two-sum · python</span>
              <span className="flex gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-success" />
                <span className="h-2.5 w-2.5 rounded-full bg-accent-2" />
                <span className="h-2.5 w-2.5 rounded-full bg-muted" />
              </span>
            </div>
            <pre className="mt-4 overflow-x-auto font-mono text-sm leading-relaxed">
              <code>
                <span className="text-muted-foreground">def</span>{" "}
                <span className="text-foreground">main</span>
                <span className="text-muted-foreground">()</span>
                <span className="text-muted-foreground">:</span>
                {"\n"}  <span className="text-muted-foreground">n</span> ={" "}
                <span className="text-accent">int</span>
                <span className="text-muted-foreground">(</span>
                <span className="text-accent">input</span>
                <span className="text-muted-foreground">())</span>
                {"\n"}  <span className="text-muted-foreground">nums</span> ={" "}
                <span className="text-accent">list</span>
                <span className="text-muted-foreground">(</span>
                <span className="text-accent">map</span>
                <span className="text-muted-foreground">(</span>
                <span className="text-accent">int</span>
                <span className="text-muted-foreground">,</span>{" "}
                <span className="text-accent">input</span>
                <span className="text-muted-foreground">().</span>
                <span className="text-accent">split</span>
                <span className="text-muted-foreground">()))</span>
                {"\n"}  <span className="text-muted-foreground"># your code here</span>
              </code>
            </pre>
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-border bg-surface-2 p-4">
              <Mochi variant="happy" size={40} className="mt-1 shrink-0 text-accent" />
              <p className="text-sm leading-relaxed text-foreground">
                “Two of six passed, and the one that broke is the empty array. What does your loop
                do when there&apos;s nothing to loop over?”
              </p>
            </div>
            <div className="mt-4 flex gap-2">
              <span className="rounded-full bg-success/15 px-3 py-1 text-xs font-medium text-success">AC · 2/6</span>
              <span className="rounded-full bg-accent-2/15 px-3 py-1 text-xs font-medium text-accent-2">WA · 2/6</span>
              <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">TLE · 0/6</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
