import Link from "next/link";
import { joinImages } from "../data/imageAssets";
import { CallToActionSection } from "./CallToActionSection";
import { InnerPageHero } from "./InnerPageHero";
import { JoinContactSection } from "./JoinContactSection";
import { ResponsiveImage } from "./ResponsiveImage";
import { SiteFooter } from "./SiteFooter";

const sectionArtworkSizes = "(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 1180px";

export const JoinPage = () => (
  <div className="joinPageRoot">
    <InnerPageHero
      eyebrow="JOIN GNSRL"
      title="Your way into GNSRL starts here."
      headline="Connect your question with the right people."
      description="Contact GNSRL, explore Membership or find the pathway that matches your interest in responsible interdisciplinary research."
      image={joinImages.hero.fallback}
      imageAsset={joinImages.hero}
      imageAlt="A diverse GNSRL community connecting questions, expertise, research programs and partnerships around shared human purpose"
      variant="immersive"
      primaryLabel="Contact GNSRL"
      primaryHref="#contact-gnsrl"
      secondaryLabel="Become a Member"
      secondaryHref="/membership/apply"
    />
    <main className="joinContent" id="explore">
      <JoinContactSection />
      <section className="joinRoutingSection">
        <div className="shell joinSectionContent">
          <div className="joinSectionIntro">
            <div><div className="eyebrow">AFTER YOU CONTACT US</div><h2>Your enquiry reaches the right people.</h2></div>
            <p>We receive it, route it to the relevant team and respond with the clearest next step.</p>
          </div>
          <div className="joinRoutingVisual captionedArtworkFrame">
            <ResponsiveImage asset={joinImages.routing} className="captionedArtworkImage joinRoutingArtwork" sizes={sectionArtworkSizes} alt="A question being received, routed to the appropriate GNSRL team and returned as a clear response" />
            <div className="joinThreeLabels" aria-label="Enquiry response stages"><span>Receive</span><span>Route</span><span>Respond</span></div>
          </div>
        </div>
      </section>
      <section className="joinMembershipSection">
        <div className="shell joinSectionContent">
          <div className="joinSectionIntro">
            <div><div className="eyebrow">MEMBERSHIP</div><h2>Turn interest into ongoing contribution.</h2></div>
            <div className="joinMembershipIntroText"><p>Membership creates a continuing way to learn across disciplines, contribute to responsible research and grow with the GNSRL community.</p><div className="joinMembershipActions"><Link className="button primaryButton" href="/membership/apply">Become a Member</Link><Link className="button lightSecondaryButton" href="/membership">Explore Membership</Link></div></div>
          </div>
          <div className="joinMembershipVisual captionedArtworkFrame">
            <ResponsiveImage asset={joinImages.membership} className="captionedArtworkImage joinMembershipArtwork" sizes={sectionArtworkSizes} alt="A diverse GNSRL membership community learning, mentoring and contributing around a shared research table" />
            <div className="joinThreeLabels joinMembershipLabels" aria-label="Membership benefits"><span>Learn across disciplines</span><span>Contribute to programs</span><span>Grow through community</span></div>
          </div>
        </div>
      </section>
    </main>
    <CallToActionSection />
    <SiteFooter />
  </div>
);
