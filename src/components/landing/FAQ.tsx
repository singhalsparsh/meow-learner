const faqs = [
  {
    question: "Do I need a good laptop?",
    answer:
      "A reasonably modern laptop with Chrome works best — the voice and AI models run locally, so older machines feel slower, not broken. TODO(phase-2): verify the real benchmark numbers.",
  },
  {
    question: "Does it work on phone?",
    answer:
      "Not yet, honestly. Phones get a read-only version of the problems plus the editor and tests, but the full voice tutor is a desktop-Chrome experience in v1.",
  },
  {
    question: "Is my code sent anywhere?",
    answer:
      "No. Your code is compiled and executed inside your browser tab. The server only ever receives your email and your progress.",
  },
  {
    question: "What if my browser doesn't support it?",
    answer:
      "We detect the fancy bits (WebGPU, speech) and degrade gracefully to a text-only mode. You can still solve problems — just without the voice.",
  },
  {
    question: "How big is the download?",
    answer:
      "The first page is tiny. Later, a compiler (~25 MB) downloads on your first Run, and the voice model (~1 GB) downloads in the background after you read your first problem — with an honest progress bar. TODO(phase-2): verify exact sizes.",
  },
];

export function FAQ() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-4 py-16 sm:px-6 sm:py-20">
      <h2 className="font-heading text-3xl font-semibold sm:text-4xl">
        Questions, <span className="text-accent">answered</span>
      </h2>
      <div className="mt-10 divide-y divide-border border-y border-border">
        {faqs.map((faq) => (
          <details key={faq.question} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-heading text-lg font-semibold">
              {faq.question}
              <span className="text-accent transition-transform group-open:rotate-45" aria-hidden="true">
                +
              </span>
            </summary>
            <p className="mt-3 max-w-3xl text-muted-foreground">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
