import { membershipPathways } from "../data/membershipForm";
import { membershipImages, pageHeroImages } from "../data/imageAssets";
import { CallToActionSection } from "./CallToActionSection";
import { InnerPageHero } from "./InnerPageHero";
import { LineIcon } from "./LineIcon";
import { ResponsiveImage } from "./ResponsiveImage";
import { SiteFooter } from "./SiteFooter";

const sectionArtworkSizes = "(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 1180px";

const membershipRoutes = [
  {
    title: membershipPathways[0],
    icon: "graduation" as const,
    description: "Students, graduates and early stage researchers",
    entry: "Research Trainee",
  },
  {
    title: membershipPathways[1],
    icon: "network" as const,
    description: "Researchers, professionals and industry specialists",
    entry: "Entry based on experience",
  },
  {
    title: membershipPathways[2],
    icon: "landmark" as const,
    description: "Universities, laboratories and organisations",
    entry: "Through nominated representatives",
  },
];

const researchProgression = [
  { title: "Research Trainee", description: "Learn and support", icon: "compass" as const },
  { title: "Research Associate", description: "Contribute consistently", icon: "user" as const },
  { title: "Researcher", description: "Own defined work", icon: "flask" as const },
  { title: "Research Lead", description: "Lead studies and people", icon: "users" as const },
  { title: "Program Director", description: "Direct programs and impact", icon: "target" as const },
];

const participation = [
  { title: "Learn across disciplines", description: "Follow questions across neuroscience, technology, health, psychology, ethics, law and policy." },
  { title: "Connect with purpose", description: "Meet peers, mentors and collaborators around shared human and societal questions." },
  { title: "Contribute meaningfully", description: "Join research, review, writing, programs and knowledge sharing activities suited to your experience." },
  { title: "Grow into leadership", description: "Develop from supported participation toward mentorship, stewardship and responsible leadership." },
];

export const MembershipPage = () => (
  <div className="membershipPageRoot">
    <InnerPageHero
      eyebrow="GNSRL MEMBERSHIP"
      title="A place to learn, contribute and lead."
      headline="Find your place in a connected research community."
      description="Membership brings people at every stage into responsible interdisciplinary work across cognition, technology and society."
      image={pageHeroImages.membership.fallback}
      imageAsset={pageHeroImages.membership}
      imageAlt="A diverse global research community connected around neuroscience, shared knowledge and responsible human impact"
      variant="immersive"
      primaryLabel="Become A Member"
      primaryHref="/membership/apply"
      secondaryLabel="Explore Membership"
      secondaryHref="#membership-purpose"
    />

    <main className="publicPage membershipContent">
      <section className="membershipVisualSection membershipPurposeSection" id="membership-purpose">
        <div className="shell membershipSectionContent">
          <div className="membershipSectionIntro">
            <div><div className="eyebrow">WHY MEMBERSHIP</div><h2>Different experience. Shared responsibility.</h2></div>
            <p>GNSRL membership creates a structured place for people at different stages to learn together, contribute responsibly and strengthen interdisciplinary research.</p>
          </div>
          <div className="membershipWideArtwork">
            <ResponsiveImage asset={membershipImages.purpose} className="sectionArtworkStandard" sizes={sectionArtworkSizes} alt="People at different career stages connected through learning, contribution, collaboration and mentorship" />
          </div>
        </div>
      </section>

      <section className="membershipPathwaysSection" id="pathways">
        <div className="shell membershipSectionContent">
          <div className="membershipSectionIntro">
            <div><div className="eyebrow">YOUR GNSRL JOURNEY</div><h2>Choose your pathway. Shape your contribution.</h2></div>
            <p>Choose the membership route that reflects your current context. Your research role develops through capability, contribution and responsibility.</p>
          </div>
          <div className="membershipJourneyMap">
            <div className="membershipMapLabel"><span>Choose your membership route</span></div>
            <div className="membershipRouteGrid">
              {membershipRoutes.map((route) => (
                <a className="membershipRouteCard plaHoverStandard" href={`/membership/apply?pathway=${encodeURIComponent(route.title)}`} key={route.title}>
                  <LineIcon name={route.icon} size={44} />
                  <h3>{route.title}</h3>
                  <p>{route.description}</p>
                  <span>{route.entry}</span>
                </a>
              ))}
            </div>
            <div className="membershipProgressionBlock">
              <div className="membershipMapLabel membershipProgressionLabel"><span>Grow through the research pathway</span></div>
              <ol className="membershipProgression" aria-label="GNSRL research progression">
                {researchProgression.map((stage) => (
                  <li key={stage.title}>
                    <span className="membershipProgressionIcon"><LineIcon name={stage.icon} size={30} /></span>
                    <span className="membershipProgressionNode" aria-hidden="true" />
                    <h3>{stage.title}</h3>
                    <p>{stage.description}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      <section className="membershipVisualSection membershipExperienceSection">
        <div className="shell membershipSectionContent">
          <div className="membershipSectionIntro">
            <div><div className="eyebrow">THE MEMBER EXPERIENCE</div><h2>Membership turns curiosity into participation.</h2></div>
            <p>Members engage through opportunities appropriate to their pathway while sharing the same commitment to evidence, respect, responsibility and human wellbeing.</p>
          </div>
          <div className="membershipExperienceLayout">
            <div className="membershipExperienceValues">
              {participation.map((item) => <article key={item.title}><h3>{item.title}</h3><p>{item.description}</p></article>)}
            </div>
            <div className="membershipExperienceArtwork"><ResponsiveImage asset={membershipImages.experience} className="sectionArtworkStandard" sizes="(max-width: 1023px) calc(100vw - 48px), 560px" alt="Members learning, connecting, contributing and leading within one research community" /></div>
          </div>
        </div>
      </section>

      <section className="membershipJourneySection">
        <div className="shell membershipSectionContent">
          <div className="membershipSectionIntro">
            <div><div className="eyebrow">FROM APPLICATION TO PARTICIPATION</div><h2>A clear route into the community.</h2></div>
            <p>Every application is reviewed for pathway fit, responsible participation and the opportunities most relevant to the applicant.</p>
          </div>
          <div className="membershipJourneyArtwork"><ResponsiveImage asset={membershipImages.journey} className="sectionArtworkStandard" sizes={sectionArtworkSizes} alt="Membership application moving through review, welcome and active contribution" /></div>
          <div className="membershipJourneyLabels" aria-label="Membership journey"><span>Application</span><span>Review</span><span>Welcome</span><span>Contribute</span></div>
        </div>
      </section>

      <section className="membershipReadySection">
        <div className="shell membershipReadyContent">
          <div className="membershipReadyCopy">
            <div className="eyebrow">READY TO BEGIN</div>
            <h2>Bring your curiosity. Find your place.</h2>
            <p>Tell us about your experience, interests and preferred contribution. The application is organized into short sections and can be reviewed before submission.</p>
            <a className="button primaryButton" href="/membership/apply">Become A Member</a>
          </div>
          <div className="membershipReadyArtwork"><ResponsiveImage asset={membershipImages.ready} className="sectionArtworkStandard" sizes="(max-width: 1023px) calc(100vw - 48px), 560px" alt="A welcoming doorway into the GNSRL research community" /></div>
        </div>
      </section>
    </main>
    <CallToActionSection />
    <SiteFooter />
  </div>
);
