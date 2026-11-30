import type { ReactNode } from "react";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { Star } from "@/components/ui/star";
import type { NeonColor } from "@/lib/colors";

/** Segnaposto per le sezioni delle prossime fasi */
export function ComingSoon({
  tone,
  title,
  phase,
  children,
}: {
  tone: NeonColor;
  title: string;
  phase: number;
  children: ReactNode;
}) {
  return (
    <Card tone={tone} className="relative overflow-hidden lg:max-w-xl">
      <Star className="absolute -right-4 -top-4 size-24 text-black" points={8} inner={0.12} />
      <CardTitle className="pr-20">{title}</CardTitle>
      <CardText className="mt-2 pr-10">{children}</CardText>
      <p className="mt-5 inline-flex rounded-full bg-black px-3 py-1 text-xs font-bold text-white">In arrivo · fase {phase}</p>
    </Card>
  );
}
