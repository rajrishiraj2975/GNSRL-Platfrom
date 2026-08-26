import { ChartNoAxesCombined, Search, Target } from "lucide-react";

const stages = [
  {
    number: "01",
    title: "DISCOVER",
    content: "Question + Domain",
    line: "Define what matters.",
    Icon: Search,
  },
  {
    number: "02",
    title: "INVESTIGATE",
    content: "Program + Evidence",
    line: "Research and test.",
    Icon: ChartNoAxesCombined,
  },
  {
    number: "03",
    title: "TRANSLATE",
    content: "Framework + Impact",
    line: "Turn knowledge into action.",
    Icon: Target,
  },
];

export const ProcessSection = () => (
  <section className="researchPathway contentSection">
    <div className="shell researchPathwayGrid">
      <div className="sectionIntroduction pathwayIntroduction">
        <div className="eyebrow">WHAT GNSRL DOES</div>
        <h2>From questions to evidence. From evidence to action.</h2>
        <p>
          We connect students, researchers and partners across disciplines to
          turn curiosity into rigorous research and transform evidence into meaningful impact.
        </p>
      </div>
      <div className="researchStages">
        {stages.map(({ number, title, content, line, Icon }, index) => (
          <article className={index === stages.length - 1 ? "researchStage impactStage" : "researchStage"} key={title}>
            <span className="stageNumber" aria-hidden="true">{number}</span>
            <span className="stageIcon" aria-hidden="true"><Icon size={48} strokeWidth={1.45} /></span>
            <h3>{title}</h3>
            <strong>{content}</strong>
            <p>{line}</p>
          </article>
        ))}
      </div>
    </div>
  </section>
);
