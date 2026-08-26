import { aboutImages } from "../data/imageAssets";
import { CallToActionSection } from "./CallToActionSection";
import { InnerPageHero } from "./InnerPageHero";
import { ResponsiveImage } from "./ResponsiveImage";
import { SiteFooter } from "./SiteFooter";
import { TeamMemberGrid } from "./TeamMemberGrid";

export const TeamPage = () => (
  <div className="teamPageRoot">
    <InnerPageHero
      eyebrow="GNSRL TEAM"
      title="Many disciplines. One responsible research community."
      headline="Meet the people shaping what comes next."
      description="Explore the researchers, practitioners and contributors connecting knowledge across cognition, technology, rights, health and society."
      image=""
      imageAlt="GNSRL team connected across research disciplines"
      visual={
        <div className="aboutHeroPeopleVisual">
          <ResponsiveImage
            priority
            alt="A diverse GNSRL research community connecting knowledge around shared human value"
            asset={aboutImages.heroPeople}
            className="aboutHeroPeopleImage"
            sizes="(max-width: 767px) 94vw, (max-width: 1023px) 76vw, 650px"
          />
        </div>
      }
      variant="immersive"
      primaryLabel="Meet the team"
      primaryHref="#team-directory"
      secondaryLabel="Join GNSRL"
      secondaryHref="/membership"
    />
    <main className="publicPage teamContent">
      <section className="teamDirectorySection" id="team-directory">
        <div className="shell teamDirectoryContent">
          <div className="teamDirectoryIntro"><div><div className="eyebrow">PEOPLE OF GNSRL</div><h2>Connected by questions that cross disciplinary boundaries.</h2></div><p>Discover the researchers, practitioners and contributors building GNSRL across disciplines, domains and programs.</p></div>
          <TeamMemberGrid placement="team" />
        </div>
      </section>
    </main>
    <CallToActionSection />
    <SiteFooter />
  </div>
);
