const features = [
  {
    title: "Talks and listens",
    body: "A voice-first loop: Mochi speaks, you answer, the tutor reacts. Hands stay on that keyboard when you want them there.",
  },
  {
    title: "Hints in a ladder, never the answer",
    body: "Hints are levels, not spoilers. You climb from a nudge to a sketch — and the tutor asks questions instead of telling.",
  },
  {
    title: "Your code never leaves the tab",
    body: "The compiler, the model and the microphone all run in your browser. There is no code to upload, because nothing is uploaded.",
  },
  {
    title: "Works offline once it's warm",
    body: "After the first run, lessons keep working with no connection. The server only ever stores your identity and your progress.",
  },
];

export function WhyDifferent() {
  return (
    <section className="border-y border-border bg-surface/40">
      <div className="mx-auto w-full max-w-[1120px] px-4 py-16 sm:px-6 sm:py-20">
        <h2 className="font-heading text-3xl font-semibold sm:text-4xl">
          Why it feels <span className="text-accent">different</span>
        </h2>
        <div className="mt-10 divide-y divide-border border-y border-border">
          {features.map((feature) => (
            <div key={feature.title} className="grid gap-2 py-6 md:grid-cols-[220px_1fr]">
              <h3 className="font-heading text-lg font-semibold">{feature.title}</h3>
              <p className="max-w-2xl text-muted-foreground">{feature.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
