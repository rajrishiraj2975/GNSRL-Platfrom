import { insightImages } from "../data/imageAssets";
import { CallToActionSection } from "./CallToActionSection";
import { InnerPageHero } from "./InnerPageHero";
import { InsightsDirectory } from "./InsightsDirectory";
import { SiteFooter } from "./SiteFooter";

export const InsightsPage = () => (
  <div className="insightsPage">
    <InnerPageHero
      eyebrow="INSIGHTS"
      title="Conversations, updates and perspectives from across GNSRL."
      headline="Research, people and ideas in motion."
      description="Discover the conversations, developments and people shaping responsible research across neuroscience, technology and society."
      image={insightImages.hero.fallback}
      imageAsset={insightImages.hero}
      imageAlt="A diverse group exchanging research ideas around shared knowledge, society and responsible governance"
      variant="immersive"
      primaryLabel="Explore Insights"
      primaryHref="#latest-insights"
      secondaryLabel="Latest Updates"
      secondaryHref="#news-updates"
    />
    <main className="insightsContent">
      <InsightsDirectory />
    </main>
    <CallToActionSection />
    <SiteFooter />
  </div>
);
