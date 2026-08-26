import { membershipImages } from "../data/imageAssets";
import { CallToActionSection } from "./CallToActionSection";
import { MembershipApplicationForm } from "./MembershipApplicationForm";
import { ResponsiveImage } from "./ResponsiveImage";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

export const MembershipApplicationPage = () => (
  <div className="membershipApplicationPage">
    <section className="membershipApplicationHero">
      <SiteHeader />
      <div className="shell membershipApplicationHeroContent">
        <div className="membershipApplicationHeroCopy">
          <a className="membershipApplicationBack" href="/membership">Membership overview</a>
          <div className="eyebrow">BECOME A MEMBER</div>
          <h1>Your place in connected research starts here.</h1>
          <p>Complete the sections below so GNSRL can understand your pathway, interests and preferred contribution.</p>
        </div>
        <div className="membershipApplicationHeroVisual">
          <ResponsiveImage
            priority
            asset={membershipImages.ready}
            className="membershipApplicationHeroImage"
            sizes="(max-width: 767px) 100vw, (max-width: 1023px) 100vw, 57vw"
            alt="A welcoming entrance to the GNSRL research community"
          />
        </div>
      </div>
    </section>
    <main className="membershipApplicationMain">
      <div className="shell"><MembershipApplicationForm /></div>
    </main>
    <CallToActionSection />
    <SiteFooter />
  </div>
);
