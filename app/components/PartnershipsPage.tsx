import { platformHeroes } from "../data/platformPages";
import { pageHeroImages, partnershipImages } from "../data/imageAssets";
import type { IconName } from "../types/content";
import { CallToActionSection } from "./CallToActionSection";
import { LineIcon } from "./LineIcon";
import { PartnerDirectory } from "./PartnerDirectory";
import { PlatformPageHero } from "./PlatformPageHero";
import { ResponsiveImage } from "./ResponsiveImage";
import { SiteFooter } from "./SiteFooter";

const partnershipPathway = ["Shared Intent", "Alignment", "Partnership Design", "Delivery", "Learning"];
const sectionArtworkSizes = "(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 1180px";

const partnershipModels: {
  icon: IconName;
  title: string;
  description: string;
  action: string;
}[] = [
  {
    icon: "landmark",
    title: "Institutional Research",
    description: "Build a shared agenda across universities, research organizations and knowledge networks.",
    action: "Start an Inquiry",
  },
  {
    icon: "network",
    title: "Program Collaboration",
    description: "Co design a defined program that brings multiple disciplines around one societal need.",
    action: "Discuss Collaboration",
  },
  {
    icon: "sparkles",
    title: "Knowledge Exchange",
    description: "Translate evidence through publications, frameworks, convenings and professional learning.",
    action: "Plan Knowledge Exchange",
  },
  {
    icon: "scale",
    title: "Responsible Innovation",
    description: "Connect research, governance, industry and policy before emerging systems reach society.",
    action: "Explore Responsible Innovation",
  },
];

const benefits = [
  { title: "Connected Expertise", description: "Bring distinct disciplines and perspectives into one useful research structure." },
  { title: "Research Capability", description: "Strengthen teams, methods and institutional capacity through work carried out together." },
  { title: "Trusted Evidence", description: "Produce knowledge shaped by clear standards, responsible governance and shared review." },
  { title: "Public Value", description: "Translate learning into outcomes that support people, society and human wellbeing." },
];

const SectionIntro = ({ eyebrow, title, description, points }: {
  eyebrow: string;
  title: string;
  description: string;
  points?: string[];
}) => (
  <div className="partnershipSectionIntro">
    <div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div>
    <div className="partnershipSectionSummary">
      <p>{description}</p>
      {points?.length ? <div className="partnershipPills">{points.map((point) => <span key={point}>{point}</span>)}</div> : null}
    </div>
  </div>
);

export const PartnershipsPage = () => (
  <div className="partnershipsPage">
    <PlatformPageHero data={platformHeroes.partnerships} imageAsset={pageHeroImages.partnerships} />
    <main className="publicPage partnershipContent" id="explore">
      <section className="partnershipVisualSection partnershipPurposeSection">
        <div className="shell partnershipSectionContent">
          <SectionIntro
            eyebrow="WHY PARTNER"
            title="Different strengths. One shared direction."
            description="Each partner brings context, capability and access that no single organization holds alone. GNSRL creates the structure for those strengths to work around a clearly defined human or societal need."
            points={["Shared Need", "Complementary Strengths", "Public Purpose"]}
          />
          <div className="partnershipWideArtwork partnershipPurposeArtwork">
            <ResponsiveImage asset={partnershipImages.purpose} className="sectionArtworkStandard" sizes={sectionArtworkSizes} alt="University, research, community and responsible technology strengths converging around a shared societal purpose" />
          </div>
        </div>
      </section>

      <section className="partnershipVisualSection partnershipPathwaySection">
        <div className="shell partnershipSectionContent">
          <SectionIntro
            eyebrow="HOW PARTNERSHIPS BEGIN"
            title="From shared intent to accountable collaboration."
            description="We align the question, define roles, establish governance, deliver the work and carry learning into the next decision."
          />
          <div className="partnershipWideArtwork partnershipPathwayArtwork">
            <ResponsiveImage asset={partnershipImages.pathway} className="sectionArtworkStandard" sizes={sectionArtworkSizes} alt="Five stages of a responsible partnership from shared intent to learning" />
          </div>
          <div className="partnershipPathwayLabels" aria-label="Partnership pathway">
            {partnershipPathway.map((step) => <span key={step}>{step}</span>)}
          </div>
        </div>
      </section>

      <section className="partnershipModelsSection">
        <div className="shell partnershipSectionContent">
          <SectionIntro
            eyebrow="WAYS TO PARTNER"
            title="Choose the structure that serves the shared need."
            description="A partnership can begin with a research question, an active program, a need for knowledge exchange or an emerging innovation that requires responsible direction."
          />
          <div className="partnershipModelGrid plaGrid plaGridFour">
            {partnershipModels.map((model) => (
              <article className="partnershipModelCard plaCard plaHoverStandard" key={model.title}>
                <span className="plaCardImage plaCardIcon"><LineIcon name={model.icon} size={44} /></span>
                <div className="plaCardBody">
                  <h3 className="plaCardTitle">{model.title}</h3>
                  <p className="plaCardDescription">{model.description}</p>
                  <a className="plaCardAction" href="/join">{model.action}</a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="partnershipVisualSection partnershipGovernanceSection">
        <div className="shell partnershipSectionContent">
          <SectionIntro
            eyebrow="GOVERNANCE THROUGHOUT"
            title="Responsibility stays visible at every stage."
            description="Partnership governance makes participation, decision rights, evidence standards, risks, resources and public accountability explicit from the beginning."
            points={["Clear Roles", "Ethical Boundaries", "Evidence Integrity", "Transparent Decisions", "Public Accountability"]}
          />
          <div className="partnershipWideArtwork partnershipGovernanceArtwork">
            <ResponsiveImage asset={partnershipImages.governance} className="sectionArtworkStandard" sizes={sectionArtworkSizes} alt="A collaborative research partnership surrounded by visible governance and accountability" />
          </div>
        </div>
      </section>

      <section className="partnershipBenefitsSection">
        <div className="shell partnershipSectionContent">
          <SectionIntro
            eyebrow="PARTNERSHIP BENEFITS"
            title="Shared work creates value that lasts beyond one project."
            description="GNSRL partnerships build connected capability while producing useful evidence, stronger institutions and responsible outcomes for people and society."
          />
          <div className="partnershipBenefitsLayout">
            <div className="partnershipBenefitGrid">
              {benefits.map((benefit) => <article key={benefit.title}><h3>{benefit.title}</h3><p>{benefit.description}</p></article>)}
            </div>
            <div className="partnershipBenefitsArtwork">
              <ResponsiveImage asset={partnershipImages.benefits} className="sectionArtworkStandard" sizes="(max-width: 1023px) calc(100vw - 48px), 560px" alt="A responsible partnership generating connected expertise, research capability, trusted evidence and public value" />
            </div>
          </div>
          <PartnerDirectory />
        </div>
      </section>
    </main>
    <CallToActionSection />
    <SiteFooter />
  </div>
);
