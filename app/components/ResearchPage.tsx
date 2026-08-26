import { platformHeroes } from "../data/platformPages";
import { pageHeroImages, researchImages } from "../data/imageAssets";
import { CallToActionSection } from "./CallToActionSection";
import { CrossDomainPathway } from "./CrossDomainPathway";
import { PlatformPageHero } from "./PlatformPageHero";
import { ResponsiveImage } from "./ResponsiveImage";
import { ResearchAudienceSection } from "./ResearchAudienceSection";
import { ResearchFieldCards } from "./ResearchFieldCards";
import { SiteFooter } from "./SiteFooter";

export const ResearchPage = () => (
  <div className="researchPageRoot">
    <PlatformPageHero data={platformHeroes.research} imageAsset={pageHeroImages.research} />
    <main className="publicPage researchPage" id="explore">
      <section className="contentSection connectedLensSection">
        <div className="shell connectedLensContent">
          <div className="connectedLensCopy">
          <div className="eyebrow">ONE CONNECTED LENS</div>
          <h2>We study more than what technology can do.</h2>
          <p>Technical systems and human systems are studied together.</p>
          </div>
          <div className="connectedLensVisual">
            <ResponsiveImage
              asset={researchImages.connectedLens}
              className="connectedLensImage sectionArtworkStandard"
              alt="Capability, human experience, rights and society connected through one human centred research lens"
              sizes="(max-width: 767px) 100vw, (max-width: 1279px) 92vw, 1180px"
            />
            <div className="connectedLensLabels" aria-label="The four connected research perspectives">
              <span className="connectedLensLabel capabilityLabel">Capability</span>
              <span className="connectedLensLabel experienceLabel">Human experience</span>
              <span className="connectedLensLabel rightsLabel">Rights</span>
              <span className="connectedLensLabel societyLabel">Society</span>
            </div>
          </div>
        </div>
      </section>
      <section className="contentSection shell researchFieldsDarkSection">
        <div className="sectionHeading">
          <div className="eyebrow">EXPLORE THE DOMAINS</div>
          <h2>Start with a field. Follow the connections.</h2>
        </div>
        <ResearchFieldCards dark />
      </section>
      <section className="contentSection crossDomainSection">
        <div className="shell">
          <div className="crossDomainHeading">
            <div className="eyebrow">CROSS DOMAIN QUESTIONS</div>
            <h2>The most important questions rarely stay in one field.</h2>
            <p>A research question moves through evidence, interpretation, responsibility and human choice.</p>
          </div>
          <CrossDomainPathway />
        </div>
      </section>
      <section className="contentSection researchMotionSection">
        <div className="shell researchMotionContent">
          <div className="sectionHeading researchMotionHeading">
            <div className="eyebrow">RESEARCH IN MOTION</div>
            <h2>A clear route from inquiry to responsible impact.</h2>
          </div>
          <div className="researchMotionVisual">
            <ResponsiveImage
              asset={researchImages.researchMotion}
              className="researchMotionImage sectionArtworkStandard"
              alt="A research signal moving from an initial question through connected research, human collaboration and structured programs to responsible impact"
              sizes="(max-width: 767px) 100vw, (max-width: 1279px) 92vw, 1180px"
            />
            <div className="researchMotionLabels" aria-label="Research pathway from question to impact">
              <span>Question</span>
              <span>Research area</span>
              <span>Domain</span>
              <span>Program</span>
              <span>Impact</span>
            </div>
          </div>
        </div>
      </section>
      <ResearchAudienceSection />
    </main>
    <CallToActionSection />
    <SiteFooter />
  </div>
);
