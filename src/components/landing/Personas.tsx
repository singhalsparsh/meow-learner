import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Mochi, type MochiVariant } from "@/components/mascot/Mochi";

interface Persona {
  name: string;
  variant: MochiVariant;
  style: string;
  available: boolean;
}

const personas: Persona[] = [
  {
    name: "Mochi",
    variant: "happy",
    style: "Warm, patient, always asks one more question.",
    available: true,
  },
  {
    name: "Biscuit",
    variant: "curl",
    style: "Tough love — fast pace, fewer hints, bigger jumps.",
    available: false,
  },
  {
    name: "Shadow",
    variant: "peek",
    style: "Quiet and minimal: hints only when you ask for them.",
    available: false,
  },
];

export function Personas() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-4 py-16 sm:px-6 sm:py-20">
      <h2 className="font-heading text-3xl font-semibold sm:text-4xl">
        Meet your <span className="text-accent">tutors</span>
      </h2>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {personas.map((persona) => (
          <Card key={persona.name} className="border-border bg-surface">
            <CardHeader>
              <div className="flex items-start justify-between">
                <Mochi variant={persona.variant} size={56} className="text-accent" />
                {!persona.available && (
                  <Badge variant="secondary" className="text-muted-foreground">
                    Unlocks later
                  </Badge>
                )}
              </div>
              <h3 className="font-heading text-xl font-semibold">{persona.name}</h3>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">{persona.style}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
