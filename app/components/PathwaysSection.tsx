import { homeImages } from "../data/imageAssets";
import { ResponsiveImage } from "./ResponsiveImage";

const pathways = [
  {
    title: "Researchers",
    description: "Join projects, access mentorship and build your research path.",
    image: homeImages.pathwayResearchers,
    alt: "Young researchers working together on a neuroscience prototype",
  },
  {
    title: "Universities",
    description: "Partner on programs and create student opportunities together.",
    image: homeImages.pathwayUniversities,
    alt: "A university mentor guiding students through neuroscience research",
  },
  {
    title: "Industry + Policy",
    description: "Collaborate to shape ethical, responsible innovation and policy.",
    image: homeImages.pathwayIndustry,
    alt: "Research, industry and policy leaders discussing responsible innovation",
  },
];

export const PathwaysSection = () => (
  <section className="contentSection pathwaysSection" aria-labelledby="pathways-title">
    <div className="shell">
      <div className="sectionIntroduction pathwaysIntroduction">
        <div className="eyebrow">FIND YOUR WAY IN</div>
        <h2 id="pathways-title">There is a place for your curiosity.</h2>
        <p>
          Students, researchers and partners collaborate across disciplines to
          create knowledge that matters.
        </p>
        <a className="textLink" href="/join">See all pathways</a>
      </div>
      <div className="pathwayGrid plaGrid plaGridThree">
        {pathways.map(({ title, description, image, alt }) => (
          <article className="pathwayCard plaCard plaHoverStandard" key={title}>
            <ResponsiveImage
              asset={image}
              className="pathwayCardImage plaCardImage"
              sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc((100vw - 68px) / 2), 377px"
              alt={alt}
            />
            <div className="pathwayCardContent plaCardBody">
              <h3 className="plaCardTitle">{title}</h3>
              <p className="plaCardDescription">{description}</p>
              <a className="plaCardAction" href="/join">Learn more</a>
            </div>
          </article>
        ))}
      </div>
    </div>
  </section>
);
