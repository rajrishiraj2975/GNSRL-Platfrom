import type { IconName } from "../types/content";
import { LineIcon } from "./LineIcon";

const stages: Array<{ icon: IconName; title: string; question: string }> = [
  { icon: "waveform", title: "Signals", question: "What can we observe?" },
  { icon: "database", title: "Data", question: "How should it be represented?" },
  { icon: "brain", title: "Inference", question: "What can responsibly be concluded?" },
  { icon: "scale", title: "Rights", question: "What must be protected?" },
  { icon: "user", title: "Agency", question: "Who remains in control?" },
];

export const CrossDomainPathway = () => (
  <div className="crossDomainPathway">
      {stages.map((stage) => (
        <article
          className="crossDomainCard plaHoverStandard"
          key={stage.title}
          tabIndex={0}
        >
          <span className="crossDomainIcon"><LineIcon name={stage.icon} size={42} /></span>
          <h3>{stage.title}</h3>
          <p>{stage.question}</p>
        </article>
      ))}
  </div>
);
