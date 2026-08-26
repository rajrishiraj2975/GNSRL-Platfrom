import { homeImages } from "../data/imageAssets";
import { ResponsiveImage } from "./ResponsiveImage";

export const SignalSection = () => (
  <section className="signalStory contentSection">
    <div className="shell signalStoryGrid">
      <div className="sectionIntroduction signalIntroduction">
        <div className="eyebrow">WHY THIS MATTERS</div>
        <h2>The future is already inside the signal.</h2>
        <p>
          From thought to action, every decision leaves a trace. Understanding
          that signal and how we use it will define a better future for everyone.
        </p>
      </div>

      <div className="signalJourney captionedArtworkFrame" aria-label="Human behaviour becomes biological signals, AI interpretation and human and societal outcomes">
        <ResponsiveImage
          eager
          asset={homeImages.signal}
          className="signalStoryImage sectionArtworkStandard captionedArtworkImage"
          sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 1180px"
          alt="A human neural network becomes biological data, passes through AI interpretation and branches into health, community, institutional and societal outcomes"
        />
        <div className="signalMilestones captionedArtworkLabels">
          <div className="signalMilestone milestoneHuman">Human behaviour</div>
          <div className="signalMilestone milestoneBiological">Biological signals</div>
          <div className="signalMilestone milestoneAI">AI interpretation</div>
          <div className="signalMilestone milestoneOutcomes">Human + societal outcomes</div>
        </div>
      </div>
    </div>
  </section>
);
