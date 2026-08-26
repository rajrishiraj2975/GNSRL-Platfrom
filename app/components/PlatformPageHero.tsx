import type { PlatformHeroData } from "../types/platform";
import type { ResponsiveImageAsset } from "./ResponsiveImage";
import { InnerPageHero } from "./InnerPageHero";

type PlatformPageHeroProps = {
  data: PlatformHeroData;
  imageAsset?: ResponsiveImageAsset;
};

export const PlatformPageHero = ({ data, imageAsset }: PlatformPageHeroProps) => (
  <InnerPageHero
    eyebrow={data.eyebrow}
    title={data.title}
    headline={data.headline}
    description={data.description}
    image={data.image}
    imageAsset={imageAsset}
    imageAlt={data.imageAlt ?? `${data.eyebrow} system diagram`}
    variant={data.variant}
    primaryLabel="Explore this page"
    primaryHref="#explore"
    secondaryLabel="Join GNSRL"
    secondaryHref="/join"
  />
);
