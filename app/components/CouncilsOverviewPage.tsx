import { CallToActionSection } from "./CallToActionSection";
import { domainImages, pageHeroImages } from "../data/imageAssets";
import { InnerPageHero } from "./InnerPageHero";
import { LineIcon } from "./LineIcon";
import { ResearchAudienceSection } from "./ResearchAudienceSection";
import { ResearchFieldCards } from "./ResearchFieldCards";
import { ResponsiveImage } from "./ResponsiveImage";
import { SiteFooter } from "./SiteFooter";

const sectionArtworkSizes = "(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 1180px";

const domainMethod = [
  {
    icon: "question" as const,
    label: "Frame",
    description: "Clarify the question and context.",
  },
  {
    icon: "users" as const,
    label: "Connect",
    description: "Bring diverse perspectives together.",
  },
  {
    icon: "star" as const,
    label: "Prioritize",
    description: "Identify what matters most now.",
  },
  {
    icon: "compass" as const,
    label: "Guide",
    description: "Set direction for responsible inquiry.",
  },
  {
    icon: "box" as const,
    label: "Translate",
    description: "Turn insights into usable outputs and action.",
  },
];

export const CouncilsOverviewPage = () => (
  <div className="domainsPageRoot">
    <InnerPageHero
      eyebrow="INTERDISCIPLINARY DOMAINS"
      title="Expertise organized around shared human questions"
      headline="Expertise organized around the questions that matter."
      description="GNSRL domains bring together perspectives from science, technology, health, psychology, law, ethics and policy to examine questions no single discipline can resolve alone."
      image={pageHeroImages.domains.fallback}
      imageAsset={pageHeroImages.domains}
      imageAlt="Six interdisciplinary knowledge streams converging around one shared human question"
      variant="immersive"
      primaryLabel="Explore the domains"
      primaryHref="#domains"
      secondaryLabel=""
    />
    <main className="publicPage domainsPage">
      <section className="contentSection domainsMethodSection" id="method">
        <div className="shell">
          <div className="domainsMethodHeading">
            <div>
              <div className="eyebrow">WHY DOMAINS</div>
              <h2>Domains turn distributed expertise into coordinated inquiry.</h2>
            </div>
            <p>Domains create a shared space to identify the right questions, connect relevant perspectives and guide work toward useful, responsible outputs.</p>
          </div>
          <div className="domainsMethodFlow">
            <div className="domainsMethodLoop" aria-hidden="true" />
            {domainMethod.map((step) => (
              <article className="domainsMethodStage" key={step.label}>
                <div className="domainsMethodIcon">
                  <LineIcon name={step.icon} size={42} />
                </div>
                <div className="domainsMethodStageCopy">
                  <h3>{step.label}</h3>
                  <p>{step.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="contentSection shell researchFieldsDarkSection" id="domains">
        <div className="sectionHeading">
          <div className="eyebrow">EXPLORE THE DOMAINS</div>
          <h2>Start with a field. Follow the connections.</h2>
        </div>
        <ResearchFieldCards dark />
      </section>
      <section className="contentSection connectedExpertiseSection">
        <div className="shell connectedExpertiseContent">
          <div className="connectedExpertiseHeading">
            <div>
            <div className="eyebrow">CONNECTED EXPERTISE</div>
              <h2>Find the intersections, not just the categories.</h2>
            </div>
            <div className="connectedExpertiseContext">
              <p>A discovery map. Connections change with the research question.</p>
              <div className="connectedExpertiseLegend" aria-label="Matrix legend">
                <span><i className="primaryMarker" aria-hidden="true" />Primary orientation</span>
                <span><i className="connectionMarker" aria-hidden="true" />Meaningful connection</span>
              </div>
            </div>
          </div>
          <div className="connectedExpertiseVisual">
            <ResponsiveImage
              asset={domainImages.connectedExpertise}
              className="connectedExpertiseImage sectionArtworkStandard"
              sizes={sectionArtworkSizes}
              alt="Matrix mapping six GNSRL domains across human data, biology, AI and inference, behaviour, rights and governance, and embodied intelligence"
            />
          </div>
        </div>
      </section>
      <section className="contentSection expertiseOutputsSection">
        <div className="shell expertiseOutputsHeadingShell">
          <div className="sectionHeading expertiseOutputsHeading">
            <div className="eyebrow">FROM EXPERTISE TO OUTPUTS</div>
            <h2>A domain connects expertise to programs, evidence and impact.</h2>
          </div>
        </div>
        <div className="shell expertiseOutputsContent">
          <div className="expertiseOutputsVisual">
            <ResponsiveImage
              asset={domainImages.expertiseOutputs}
              className="expertiseOutputsImage sectionArtworkStandard"
              sizes={sectionArtworkSizes}
              alt="A continuous knowledge bridge connecting a research question through a domain, program and evidence to responsible impact"
            />
            <div className="expertiseOutputsLabels" aria-label="From expertise to outputs pathway">
              <span>Question</span>
              <span>Domain</span>
              <span>Program</span>
              <span>Evidence</span>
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
