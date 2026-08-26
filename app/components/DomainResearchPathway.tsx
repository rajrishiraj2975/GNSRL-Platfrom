import type { CouncilPathwayStep } from "../types/council";
import { LineIcon } from "./LineIcon";

type DomainResearchPathwayProps = {
  steps: CouncilPathwayStep[];
};

export const DomainResearchPathway = ({ steps }: DomainResearchPathwayProps) => (
  <div className="domainResearchPathway" aria-label="Research pathway">
    {steps.map(({ description, icon, title }, index) => (
      <article className="domainPathwayStep" key={title}>
        <div className="domainPathwayMarker">
          <span className="domainPathwayNumber">{String(index + 1).padStart(2, "0")}</span>
          <span className="domainPathwayIcon"><LineIcon name={icon} size={36} /></span>
        </div>
        <h3>{title}</h3>
        <p>{description}</p>
        {index < steps.length - 1 ? <span className="domainPathwayConnector" aria-hidden="true" /> : null}
      </article>
    ))}
  </div>
);
