import { participationSteps } from "../data/homeContent";
import { homeImages } from "../data/imageAssets";
import { ResponsiveImage } from "./ResponsiveImage";

const participationImages = [
  {
    asset: homeImages.participationExplore,
    alt: "Blue three dimensional compass representing exploration",
  },
  {
    asset: homeImages.participationConnect,
    alt: "Blue three dimensional community network representing connection",
  },
  {
    asset: homeImages.participationContribute,
    alt: "Blue three dimensional brain and research network representing contribution",
  },
  {
    asset: homeImages.participationLead,
    alt: "Golden three dimensional lighthouse representing leadership",
  },
];

export const ParticipationSection = () => (
  <section className="contentSection participationSection">
    <div className="shell">
      <div className="sectionIntroduction participationIntroduction">
        <div className="eyebrow">HOW PARTICIPATION WORKS</div>
        <h2>From curiosity to contribution.</h2>
      </div>
      <div className="participationCardGrid plaGrid plaGridFour">
        {participationSteps.map(({ title, description }, stepIndex) => (
          <article className="participationCard plaCard plaHoverStandard" key={title}>
            <div className={stepIndex === 3 ? "participationVisual plaCardImage leadVisual" : "participationVisual plaCardImage"}>
              <ResponsiveImage
                alt={participationImages[stepIndex].alt}
                asset={participationImages[stepIndex].asset}
                className="participationImage"
                sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc((100vw - 68px) / 2), 277px"
              />
            </div>
            <div className="participationCardCopy plaCardBody">
              <h3 className="plaCardTitle">{title}</h3>
              <p className="plaCardDescription">{description}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  </section>
);
