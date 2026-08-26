import { Activity, Bot, BrainCircuit, Database, Dna, Scale } from "lucide-react";
import type { IconName } from "../types/content";

const researchIconComponents = {
  activity: Activity,
  bot: Bot,
  brain: BrainCircuit,
  database: Database,
  dna: Dna,
  scale: Scale,
};

type ResearchFieldIconProps = {
  name: IconName;
};

export const ResearchFieldIcon = ({ name }: ResearchFieldIconProps) => {
  const IconComponent = researchIconComponents[name as keyof typeof researchIconComponents];

  return <IconComponent aria-hidden="true" size={52} strokeWidth={1.5} />;
};
