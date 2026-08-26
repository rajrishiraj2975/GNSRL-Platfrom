import type { CouncilPageData } from "../types/council";
import { domainDetailImages } from "../data/imageAssets";
import { CallToActionSection } from "./CallToActionSection";
import { CouncilQuestionGrid } from "./CouncilQuestionGrid";
import { DomainConnectionGrid, DomainDetailCardGrid } from "./DomainDetailCardGrid";
import { DomainResearchPathway } from "./DomainResearchPathway";
import { InnerPageHero } from "./InnerPageHero";
import { SiteFooter } from "./SiteFooter";

type CouncilDetailPageProps = {
  council: CouncilPageData;
};

export const CouncilDetailPage = ({ council }: CouncilDetailPageProps) => (
  <div className="domainDetailPageRoot">
    <InnerPageHero
      eyebrow={council.shortName.toUpperCase()}
      title={council.title}
      headline={council.headline}
      description={council.description}
      image={council.heroImage}
      imageAsset={domainDetailImages[council.slug]}
      imageAlt={`${council.shortName} research domain diagram`}
      primaryLabel="Explore this domain"
      primaryHref="#why-this-domain-matters"
      secondaryLabel="Join the research"
      secondaryHref="#contribute"
      variant="immersive"
    />
    <main className="publicPage domainDetailPage">
      <section className="domainDetailSection domainWhySection" id="why-this-domain-matters">
        <div className="shell domainSectionInner">
          <div className="domainSectionIntro domainSectionIntroSplit">
            <div>
              <div className="eyebrow">WHY THIS DOMAIN MATTERS</div>
              <h2>{council.whyTitle}</h2>
            </div>
            <p>{council.whyDescription}</p>
          </div>
          <div className="domainWhyPrinciple">
            <span>Human context</span>
            <span>Visible uncertainty</span>
            <span>Responsible evidence</span>
            <span>Accountable outcomes</span>
          </div>
        </div>
      </section>
      <section className="domainDetailSection" id="scope">
        <div className="shell domainSectionInner">
          <div className="domainSectionIntro">
            <div className="eyebrow">WHAT WE STUDY</div>
            <h2>Four connected lenses shape this domain.</h2>
          </div>
          <DomainDetailCardGrid cards={council.focusAreas} />
        </div>
      </section>
      <section className="domainDetailSection" id="questions">
        <div className="shell domainSectionInner">
          <div className="domainSectionIntro">
            <div className="eyebrow">QUESTIONS SHAPING THE DOMAIN</div>
            <h2>Responsible research begins with the right questions.</h2>
          </div>
          <CouncilQuestionGrid questions={council.questions} />
        </div>
      </section>
      <section className="domainDetailSection domainPathwaySection">
        <div className="shell domainSectionInner">
          <div className="domainSectionIntro domainSectionIntroSplit">
            <div>
              <div className="eyebrow">HOW THE RESEARCH MOVES</div>
              <h2>Evidence moves through a visible pathway.</h2>
            </div>
            <p>Each stage keeps purpose, context, uncertainty and responsibility connected from the first question to the final outcome.</p>
          </div>
          <DomainResearchPathway steps={council.pathway} />
        </div>
      </section>
      <section className="domainDetailSection">
        <div className="shell domainSectionInner">
          <div className="domainSectionIntro">
            <div className="eyebrow">CONNECTED ACROSS GNSRL</div>
            <h2>{council.shortName} is part of a larger research system.</h2>
          </div>
          <DomainConnectionGrid connections={council.connections} />
        </div>
      </section>
      <section className="domainDetailSection">
        <div className="shell domainSectionInner">
          <div className="domainSectionIntro">
            <div className="eyebrow">FROM RESEARCH TO VALUE</div>
            <h2>Turn inquiry into useful, responsible outputs.</h2>
          </div>
          <DomainDetailCardGrid cards={council.outputs} />
        </div>
      </section>
      <section className="domainDetailSection domainContributionSection" id="contribute">
        <div className="shell domainSectionInner">
          <div className="domainSectionIntro domainSectionIntroSplit">
            <div>
              <div className="eyebrow">BRING YOUR EXPERTISE</div>
              <h2>{council.invitation}</h2>
            </div>
            <p>Bring a discipline, a research question or a responsible method. GNSRL creates the shared structure for them to work together.</p>
          </div>
          <DomainDetailCardGrid cards={council.contributions} />
          <div className="domainContributionActions">
            <a className="button primaryButton" href="/join">Join GNSRL</a>
            <a className="button secondaryButton" href="/partnerships">Discuss a partnership</a>
          </div>
        </div>
      </section>
    </main>
    <CallToActionSection />
    <SiteFooter />
  </div>
);
