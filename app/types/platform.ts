import type { IconName } from "./content";

export type PlatformHeroData = {
  eyebrow: string;
  title: string;
  headline: string;
  description: string;
  image: string;
  imageAlt?: string;
  variant?: "default" | "immersive";
};

export type InfoCardItem = {
  icon: IconName;
  title: string;
  description: string;
  href?: string;
  action?: string;
};
