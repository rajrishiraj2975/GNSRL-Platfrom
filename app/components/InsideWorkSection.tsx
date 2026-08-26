import { homeImages } from "../data/imageAssets";
import { ResponsiveImage } from "./ResponsiveImage";

const insideWorkCards = [
  {
    title: "Featured Projects",
    href: "/programs",
    image: homeImages.insideFeatured,
    alt: "Young researchers testing a neuroscience project prototype",
    description: "Follow active interdisciplinary programs connecting research, governance and public need.",
  },
  {
    title: "Recent Publications",
    href: "/publications",
    image: homeImages.insidePublications,
    alt: "Open neuroscience publication with research charts and data",
    description: "Read papers, frameworks and evidence designed to be understood, shared and used.",
  },
  {
    title: "Open Collaborations",
    href: "/partnerships",
    image: homeImages.insideCollaborations,
    alt: "Diverse young researchers collaborating around a shared brain model",
    description: "Find opportunities to contribute expertise, build partnerships and shape shared work.",
  },
  {
    title: "Insights",
    href: "/insights",
    image: homeImages.insideInterviews,
    alt: "Recorded neuroscience interview with a researcher and host",
    description: "Follow conversations, perspectives and updates from across the GNSRL community.",
  },
];

export const InsideWorkSection = () => (
  <section className="contentSection insideWorkSection">
    <div className="shell">
      <div className="sectionIntroduction insideWorkIntroduction">
        <div className="eyebrow">INSIDE THE WORK</div>
        <h2>Research you can follow, join and use.</h2>
      </div>
      <div className="contentCardGrid plaGrid plaGridFour">
        {insideWorkCards.map(({ title, href, image, alt, description }) => (
          <a className="insideWorkCard plaCard plaHoverStandard" href={href} key={title}>
            <ResponsiveImage
              asset={image}
              className="contentCardImage plaCardImage"
              sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc((100vw - 68px) / 2), 277px"
              alt={alt}
            />
            <span className="plaCardBody">
              <strong className="plaCardTitle">{title}</strong>
              <span className="plaCardDescription">{description}</span>
              <span className="plaCardAction">Explore</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  </section>
);
