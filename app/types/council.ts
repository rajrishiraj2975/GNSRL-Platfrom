import type { IconName } from "./content";

export type CouncilStep = {
  icon: IconName;
  label: string;
};

export type CouncilContentCard = {
  description: string;
  icon: IconName;
  title: string;
};

export type CouncilPathwayStep = CouncilContentCard;

export type CouncilConnection = {
  description: string;
  href: string;
  name: string;
};

export type CouncilPageData = {
  slug: string;
  shortName: string;
  title: string;
  headline: string;
  description: string;
  heroImage: string;
  whyTitle: string;
  whyDescription: string;
  focusAreas: CouncilContentCard[];
  questions: string[];
  pathway: CouncilPathwayStep[];
  connections: CouncilConnection[];
  outputs: CouncilContentCard[];
  contributions: CouncilContentCard[];
  invitation: string;
};
