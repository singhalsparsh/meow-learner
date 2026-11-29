export function PrivacySection() {
  return (
    <section className="border-y border-border bg-surface/40">
      <div className="mx-auto w-full max-w-[1120px] px-4 py-16 sm:px-6 sm:py-20">
        <h2 className="font-heading text-3xl font-semibold sm:text-4xl">
          Privacy, in plain <span className="text-accent">words</span>
        </h2>
        <p className="mt-6 max-w-3xl text-lg leading-relaxed text-muted-foreground">
          The model, the compiler and the microphone all run inside your browser. Your code never
          leaves your tab, and Mochi&apos;s voice is synthesized on your device. The server stores two
          things and nothing else: your email (so you can sign in) and your progress (so it syncs
          across your devices).
        </p>
      </div>
    </section>
  );
}
