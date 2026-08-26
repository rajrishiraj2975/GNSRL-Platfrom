import { researchImages } from "../data/imageAssets";
import type { ResponsiveImageAsset } from "./ResponsiveImage";
import { ResponsiveImage } from "./ResponsiveImage";

const researchAudiences: Array<{
  action: string;
  alt: string;
  description: string;
  href: string;
  image: ResponsiveImageAsset;
  title: string;
}> = [
  {
    title: "Students + emerging researchers",
    description: "Learn, contribute and grow with expert guidance.",
    href: "/membership",
    action: "Explore Membership",
    image: researchImages.audienceStudents,
    alt: "Students and emerging researchers learning within a connected research community",
  },
  {
    title: "Researchers",
    description: "Connect across fields and co create new knowledge.",
    href: "/domains",
    action: "Find a Domain",
    image: researchImages.audienceResearchers,
    alt: "Researchers advancing a collaborative neuroscience project",
  },
  {
    title: "Institutions",
    description: "Partner on initiatives that advance responsible research.",
    href: "/partnerships",
    action: "Discuss a Partnership",
    image: researchImages.audienceInstitutions,
    alt: "University and institutional partners collaborating on research",
  },
  {
    title: "Industry + policy",
    description: "Translate evidence into ethical, real world impact.",
    href: "/contact",
    action: "Contact GNSRL",
    image: researchImages.audienceIndustryPolicy,
    alt: "Industry and policy leaders discussing responsible innovation",
  },
];

export const ResearchAudienceSection = () => (
  <section className="contentSection researchAudienceSection">
    <div className="shell researchAudienceLayout">
      <div className="researchAudienceIntro">
        <div className="eyebrow">FIND YOUR PLACE</div>
        <h2>Bring your discipline.<br />Work across its boundaries.</h2>
      </div>
      <div className="researchAudienceGrid plaGrid plaGridFour">
        {researchAudiences.map((audience) => (
          <a className="researchAudienceCard plaCard plaHoverStandard" href={audience.href} key={audience.title}>
            <ResponsiveImage
              asset={audience.image}
              className="researchAudienceImage plaCardImage"
              alt={audience.alt}
              sizes="(max-width: 700px) calc(100vw - 32px), (max-width: 1000px) calc((100vw - 76px) / 2), 277px"
            />
            <span className="researchAudienceCardBody plaCardBody">
              <strong className="plaCardTitle">{audience.title}</strong>
              <span className="researchAudienceDescription plaCardDescription">{audience.description}</span>
              <span className="researchAudienceAction plaCardAction">{audience.action} <b aria-hidden="true">→</b></span>
            </span>
          </a>
        ))}
      </div>
    </div>
  </section>
);
