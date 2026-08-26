import { platformHeroes } from "../data/platformPages";
import { pageHeroImages, programImages } from "../data/imageAssets";
import { CallToActionSection } from "./CallToActionSection";
import { OngoingProgramsGrid } from "./OngoingProgramsGrid";
import { ManagedContentBrowser } from "./ManagedContentBrowser";
import { PlatformPageHero } from "./PlatformPageHero";
import { ResponsiveImage } from "./ResponsiveImage";
import { SiteFooter } from "./SiteFooter";

const sectionArtworkSizes = "(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 1180px";

const SectionIntro = ({
  eyebrow,
  title,
  description,
  points,
}: {
  eyebrow: string;
  title: string;
  description: string;
  points: string[];
}) => (
  <div className="programSectionIntro">
    <div>
      <div className="eyebrow">{eyebrow}</div>
      <h2>{title}</h2>
    </div>
    <div className="programSectionSummary">
      <p>{description}</p>
      <div className="programSectionPoints" aria-label={`${eyebrow} principles`}>
        {points.map((point) => <span key={point}>{point}</span>)}
      </div>
    </div>
  </div>
);

export const ProgramsPage = () => (
  <div className="programsPage">
    <PlatformPageHero data={platformHeroes.programs} imageAsset={pageHeroImages.programs} />
    <main className="publicPage programsContent" id="explore">
      <section className="programVisualSection programFormationSection">
        <div className="shell programVisualContent">
          <SectionIntro
            eyebrow="HOW PROGRAMS BEGIN"
            title="Shared needs shape the research."
            description="GNSRL begins with a human or societal need, connects the relevant research domains and defines a focused program of work."
            points={["Shared Need", "Connected Domains", "Program Design"]}
          />
          <div className="programSectionArtwork programSectionArtworkLight">
            <ResponsiveImage
              asset={programImages.formation}
              className="sectionArtworkStandard"
              sizes={sectionArtworkSizes}
              alt="Connected research domains gathering around a shared human need"
            />
          </div>
        </div>
      </section>

      <section className="programVisualSection programGovernanceSection">
        <div className="shell programVisualContent">
          <SectionIntro
            eyebrow="GOVERNANCE BY DESIGN"
            title="Responsibility is built into every program."
            description="Governance guides who participates, how evidence is handled, how decisions are made and how outcomes are shared."
            points={["Ethics and Rights", "Scientific Integrity", "Transparent Decisions", "Public Accountability"]}
          />
          <div className="programSectionArtwork programSectionArtworkDark programGovernanceArtwork">
            <ResponsiveImage
              asset={programImages.governance}
              className="sectionArtworkStandard"
              sizes={sectionArtworkSizes}
              alt="A research ecosystem shaped by governance, public participation and accountable decision making"
            />
          </div>
        </div>
      </section>

      <section className="programsOngoingSection" id="portfolio">
        <div className="shell programsOngoingContent">
          <div className="programSectionIntro programsOngoingIntro">
            <div>
              <div className="eyebrow">ONGOING PROGRAMS</div>
              <h2>Research in motion across connected domains.</h2>
            </div>
            <div className="programSectionSummary">
              <p>Explore active GNSRL programs addressing human, technological and societal questions through interdisciplinary research.</p>
            </div>
          </div>
          <OngoingProgramsGrid />
          <div className="programSearchList">
            <div className="eyebrow">SEARCH ALL PROGRAMS</div>
            <h3>Find a program beyond the eight OnScreen selections.</h3>
            <ManagedContentBrowser kind="program" />
          </div>
        </div>
      </section>

      <section className="programVisualSection programImpactSection">
        <div className="shell programVisualContent">
          <SectionIntro
            eyebrow="FROM EVIDENCE TO IMPACT"
            title="Programs translate evidence into value for people and society."
            description="Program outcomes move beyond research activity to strengthen understanding, responsible systems and human wellbeing."
            points={["People", "Wellbeing", "Society", "Responsible Systems"]}
          />
          <div className="programSectionArtwork programSectionArtworkDark">
            <ResponsiveImage
              asset={programImages.impact}
              className="sectionArtworkStandard"
              sizes={sectionArtworkSizes}
              alt="Scientific evidence contributing to people, wellbeing, society and responsible systems"
            />
          </div>
        </div>
      </section>

      <section className="programsSharedWorkSection">
        <div className="shell programsSharedWorkContent">
          <div className="programsSharedWorkIntro">
            <div>
              <div className="eyebrow">TURN A QUESTION INTO SHARED KNOWLEDGE</div>
              <h2>Explore ongoing programs or help shape what comes next.</h2>
            </div>
            <div className="programsSharedWorkActions">
              <a className="button primaryButton" href="#portfolio">View Ongoing Programs</a>
              <a className="button secondaryButton" href="/join">Join GNSRL</a>
            </div>
          </div>
          <div className="programsSharedWorkVisual">
            <ResponsiveImage
              asset={programImages.sharedWork}
              className="sectionArtworkStandard"
              sizes={sectionArtworkSizes}
              alt="A question becomes a collaborative program, produces evidence and returns learning to the next question"
            />
          </div>
        </div>
      </section>
    </main>
    <CallToActionSection />
    <SiteFooter />
  </div>
);
