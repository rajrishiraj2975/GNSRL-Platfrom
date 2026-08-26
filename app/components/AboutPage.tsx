import type { IconName } from "../types/content";
import { aboutImages } from "../data/imageAssets";
import { CallToActionSection } from "./CallToActionSection";
import { InnerPageHero } from "./InnerPageHero";
import { LineIcon } from "./LineIcon";
import { ResponsiveImage } from "./ResponsiveImage";
import { SiteFooter } from "./SiteFooter";
import { TeamMemberGrid } from "./TeamMemberGrid";

const inquiryAreas: { icon: IconName; title: string; description: string }[] = [
  { icon: "brain", title: "Cognition and Behaviour", description: "How emerging systems influence thought, attention, decision making and human experience." },
  { icon: "activity", title: "Health and Biological Systems", description: "How neurotechnology, biosensing and biodigital infrastructures affect cognitive and physical wellbeing." },
  { icon: "scale", title: "Identity, Autonomy and Rights", description: "How technological integration reshapes agency, cognitive liberty, dignity and fundamental rights." },
  { icon: "users", title: "Society and Governance", description: "How evidence, institutions and policy can guide responsible innovation for equitable public value." },
];

const workingMethods: { icon: IconName; title: string; description: string }[] = [
  { icon: "question", title: "Frame the Human Question", description: "Begin with the human or societal change that needs deeper understanding." },
  { icon: "network", title: "Connect Disciplines", description: "Bring neuroscience, engineering, law, psychology, ethics, data and life sciences together." },
  { icon: "activity", title: "Build Responsible Evidence", description: "Combine research, policy analysis and critical review through clear standards." },
  { icon: "target", title: "Translate for Public Value", description: "Develop insights and governance approaches that support people, institutions and society." },
];

export const AboutPage = () => (
  <div className="aboutPageRoot">
    <InnerPageHero
      eyebrow="ABOUT GNSRL"
      title="An independent initiative of the Interdisciplinary Research Foundation (India)."
      headline="Understanding the future of human and technological systems."
      description="GNSRL studies how emerging technologies reshape cognition, behaviour, identity, health and society—and how responsible governance can keep progress aligned with human values."
      image=""
      imageAlt="Human questions connected to neuroscience, technology, rights and society"
      visual={
        <div className="aboutHeroPeopleVisual">
          <ResponsiveImage
            priority
            alt="Diverse researchers and practitioners connecting knowledge around shared human value"
            asset={aboutImages.heroPeople}
            className="aboutHeroPeopleImage"
            sizes="(max-width: 767px) 94vw, (max-width: 1023px) 76vw, 650px"
          />
        </div>
      }
      variant="immersive"
      primaryLabel="Explore our purpose"
      primaryHref="#about-purpose"
      secondaryLabel="Meet the team"
      secondaryHref="#our-team"
    />
    <main className="publicPage aboutContent" id="explore">
      <section className="aboutStorySection" id="about-purpose">
        <div className="shell aboutSectionContent">
          <div className="aboutSectionIntro">
            <div><div className="eyebrow">WHO WE ARE</div><h2>One research initiative. Many connected disciplines.</h2></div>
            <p>GNSRL connects science, technology and governance to understand how emerging systems shape people and society.</p>
          </div>
          <div className="aboutDisciplineVisual">
            <ResponsiveImage
              alt="People connecting neuroscience, engineering, ethics, psychology, data science and life sciences"
              asset={aboutImages.connectedDisciplines}
              className="aboutDisciplineArtwork"
              sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 1180px"
            />
            <div className="aboutDisciplineLabels" aria-label="Connected disciplines">
              <span>Neuroscience</span><span>Engineering</span><span>Law + Ethics</span><span>Psychology</span><span>Data Science</span><span>Life Sciences</span>
            </div>
          </div>
        </div>
      </section>

      <section className="aboutInquirySection">
        <div className="shell aboutSectionContent">
          <div className="aboutSectionIntro">
            <div><div className="eyebrow">WHAT WE STUDY</div><h2>Human consequences remain visible across every field.</h2></div>
            <p>Our research connects technological capability with the human experience, rights, institutions and societal systems it will influence.</p>
          </div>
          <div className="aboutInquiryGrid plaGrid plaGridFour">
            {inquiryAreas.map((area) => (
              <article className="aboutInquiryCard plaCard plaHoverStandard" key={area.title}>
                <span className="plaCardImage plaCardIcon"><LineIcon name={area.icon} size={46} /></span>
                <div className="plaCardBody"><h3 className="plaCardTitle">{area.title}</h3><p className="plaCardDescription">{area.description}</p></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="aboutDirectionSection">
        <div className="shell aboutSectionContent">
          <div className="aboutSectionIntro">
            <div><div className="eyebrow">VISION + MISSION</div><h2>Progress should expand possibility without diminishing human agency.</h2></div>
            <p>Our direction combines ambitious scientific inquiry with a strong commitment to dignity, autonomy, wellbeing and societal resilience.</p>
          </div>
          <div className="aboutDirectionGrid">
            <article><LineIcon name="sparkles" size={50} /><div><h3>Vision</h3><p>A future where emerging technologies strengthen human cognition, autonomy, wellbeing and societal resilience.</p></div></article>
            <article><LineIcon name="target" size={50} /><div><h3>Mission</h3><p>Conduct interdisciplinary research and develop governance frameworks that guide responsible innovation.</p></div></article>
          </div>
        </div>
      </section>

      <section className="aboutMethodSection">
        <div className="shell aboutSectionContent">
          <div className="aboutSectionIntro">
            <div><div className="eyebrow">HOW WE WORK</div><h2>From a human question to responsible public value.</h2></div>
            <p>Every initiative connects evidence, diverse expertise and governance from the beginning rather than treating responsibility as a final review.</p>
          </div>
          <div className="aboutMethodGrid plaGrid plaGridFour">
            {workingMethods.map((method) => (
              <article className="aboutMethodCard plaCard plaHoverStandard" key={method.title}>
                <span className="plaCardImage plaCardIcon"><LineIcon name={method.icon} size={46} /></span>
                <div className="plaCardBody"><h3 className="plaCardTitle">{method.title}</h3><p className="plaCardDescription">{method.description}</p></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="aboutTeamSection" id="our-team">
        <div className="shell aboutTeamContent">
          <div className="aboutSectionIntro">
            <div><div className="eyebrow">OUR TEAM</div><h2>People connecting knowledge across disciplines.</h2></div>
            <p>Meet a selection of the researchers and contributors connecting knowledge across GNSRL, then explore the complete team behind the wider community.</p>
          </div>
          <TeamMemberGrid placement="about" showMeetTeamLink />
        </div>
      </section>
    </main>
    <CallToActionSection />
    <SiteFooter />
  </div>
);
