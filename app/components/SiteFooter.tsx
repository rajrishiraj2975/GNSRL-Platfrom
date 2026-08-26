import { footerLinkColumns } from "../data/homeContent";
import { ManagedLegalLinks } from "./ManagedLegalLinks";
import { ManagedSocialLinks } from "./ManagedSocialLinks";

const footerLinkRoutes: Record<string, string> = {
  About: "/about",
  Domains: "/domains",
  Research: "/research",
  Programs: "/programs",
  Library: "/publications",
  Membership: "/membership",
  Partners: "/partnerships",
  Insights: "/insights",
  "Our Team": "/team",
  Contact: "/join#contact-gnsrl",
};

export const SiteFooter = () => (
  <footer className="siteFooter">
    <div className="shell footerGrid">
      <div className="footerBrand">
        <h2>GNSRL</h2>
        <strong>GenNeuroSociety Research Lab</strong>
        <p>An interdisciplinary research community exploring neuroscience, technology and society.</p>
      </div>
      <div className="footerLinkArea">
        <nav aria-label="Footer" className="footerNavigation">
          {footerLinkColumns.map((links, columnIndex) => (
            <div className="footerColumn" key={columnIndex}>
              {links.map((link) => (
                <a href={footerLinkRoutes[link] ?? "#"} key={link}>{link}</a>
              ))}
              {columnIndex === footerLinkColumns.length - 1 && <ManagedLegalLinks />}
            </div>
          ))}
        </nav>
        <ManagedSocialLinks />
      </div>
    </div>
  </footer>
);
