import { homeImages } from "../data/imageAssets";
import { ResponsiveImage } from "./ResponsiveImage";

export const SystemSection = () => (
  <section className="contentSection systemSection">
    <div className="shell systemSectionInner">
      <div className="sectionIntroduction systemIntroduction">
        <div className="eyebrow">HOW THE WORK CONNECTS</div>
        <h2>One system. Many pathways. Published knowledge.</h2>
        <p>
          Questions bring expertise together. Domains shape focused programs,
          programs build evidence and evidence becomes knowledge that can be shared.
        </p>
      </div>
      <div className="systemJourney captionedArtworkFrame">
        <ResponsiveImage
          asset={homeImages.system}
          className="systemJourneyImage sectionArtworkStandard captionedArtworkImage"
          sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 1180px"
          alt="A human question connects expertise, research and evidence to published knowledge"
        />
        <div className="systemMilestones captionedArtworkLabels" aria-label="Questions connect to expertise, research and published knowledge">
          <span>Human questions</span>
          <span>Connected expertise</span>
          <span>Research + evidence</span>
          <span>Published knowledge</span>
        </div>
      </div>
    </div>
  </section>
);
