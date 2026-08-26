import type { ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";
import { LoadingImage } from "./LoadingImage";
import { ResponsiveImage, type ResponsiveImageAsset } from "./ResponsiveImage";

type InnerPageHeroProps = {
  eyebrow: string;
  title: string;
  headline: string;
  description: string;
  image: string;
  imageAsset?: ResponsiveImageAsset;
  imageAlt: string;
  visual?: ReactNode;
  primaryLabel?: string;
  primaryHref?: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  variant?: "default" | "immersive";
};

export const InnerPageHero = ({
  eyebrow,
  title,
  headline,
  description,
  image,
  imageAsset,
  imageAlt,
  visual,
  primaryLabel = "Explore the Key Questions",
  primaryHref = "#questions",
  secondaryLabel = "View Domain Scope",
  secondaryHref = "#scope",
  variant = "default",
}: InnerPageHeroProps) => (
  <section className={`innerPageHero ${variant === "immersive" ? "innerPageHeroImmersive" : ""}`.trim()}>
    <SiteHeader />
    <div className="shell innerHeroGrid">
      <div className="innerHeroCopy">
        <div className="eyebrow">{eyebrow}</div>
        <p className="innerHeroTitle">{title}</p>
        <h1>{headline}</h1>
        <p>{description}</p>
        <div className="innerHeroActions">
          <a className="button primaryButton" href={primaryHref}>{primaryLabel}</a>
          {secondaryLabel ? <a className="button secondaryButton" href={secondaryHref}>{secondaryLabel}</a> : null}
        </div>
      </div>
      <div className="innerHeroVisual">
        {visual ?? (imageAsset ? (
          <ResponsiveImage
            priority
            alt={imageAlt}
            asset={imageAsset}
            className="innerHeroDiagram"
            sizes="(max-width: 767px) 100vw, (max-width: 1023px) 80vw, (min-width: 1920px) 1095px, 57vw"
          />
        ) : (
          <LoadingImage priority className="innerHeroDiagram" src={image} alt={imageAlt} />
        ))}
      </div>
    </div>
  </section>
);
