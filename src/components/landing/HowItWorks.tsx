import { Card, CardContent, CardHeader } from "@/components/ui/card";

const steps = [
  {
    number: "01",
    title: "Speak first",
    detail: "Mochi reads the problem aloud and opens the mic. You answer out loud, exactly like a real interview.",
  },
  {
    number: "02",
    title: "Solve in the browser",
    detail: "You write code in a real editor with real tests running on your own device — nothing is uploaded.",
  },
  {
    number: "03",
    title: "Hear exactly what to fix",
    detail: "The tutor reacts to the actual verdict and asks the next question. It never dumps the answer.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto w-full max-w-[1120px] px-4 py-16 sm:px-6 sm:py-20">
      <h2 className="font-heading text-3xl font-semibold sm:text-4xl">
        How a lesson <span className="text-accent">works</span>
      </h2>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {steps.map((step) => (
          <Card key={step.number} className="border-border bg-surface">
            <CardHeader>
              <span className="font-heading text-sm text-muted-foreground">{step.number}</span>
              <h3 className="font-heading text-xl font-semibold">{step.title}</h3>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">{step.detail}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
