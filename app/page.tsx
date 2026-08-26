import { CallToActionSection } from "./components/CallToActionSection";
import { FieldsSection } from "./components/FieldsSection";
import { HeroSection } from "./components/HeroSection";
import { InsideWorkSection } from "./components/InsideWorkSection";
import { ParticipationSection } from "./components/ParticipationSection";
import { PathwaysSection } from "./components/PathwaysSection";
import { ProcessSection } from "./components/ProcessSection";
import { SignalSection } from "./components/SignalSection";
import { SiteFooter } from "./components/SiteFooter";
import { SystemSection } from "./components/SystemSection";

const HomePage = () => (
  <main className="homePage">
    <HeroSection />
    <SignalSection />
    <ProcessSection />
    <FieldsSection />
    <SystemSection />
    <InsideWorkSection />
    <PathwaysSection />
    <ParticipationSection />
    <CallToActionSection />
    <SiteFooter />
  </main>
);

export default HomePage;
