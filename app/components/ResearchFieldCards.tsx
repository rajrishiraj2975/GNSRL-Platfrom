"use client";

import { useState } from "react";
import { researchFields } from "../data/homeContent";
import { ResearchFieldIcon } from "./ResearchFieldIcon";

type ResearchFieldCardsProps = {
  dark?: boolean;
};

export const ResearchFieldCards = ({ dark = false }: ResearchFieldCardsProps) => {
  const [selectedFieldIndex, setSelectedFieldIndex] = useState(0);

  return (
    <div className={`fieldGrid plaGrid plaGridThree${dark ? " fieldGridDark" : ""}`}>
      {researchFields.map(({ icon, title, description, pageHref }, fieldIndex) => (
        <a
          className={fieldIndex === selectedFieldIndex ? "fieldCard plaCard plaHoverStandard activeField" : "fieldCard plaCard plaHoverStandard"}
          href={pageHref}
          key={title}
          onFocus={() => setSelectedFieldIndex(fieldIndex)}
          onMouseEnter={() => setSelectedFieldIndex(fieldIndex)}
        >
          <span className="fieldIcon plaCardImage"><ResearchFieldIcon name={icon} /></span>
          <span className="plaCardBody">
            <strong className="plaCardTitle">{title}</strong>
            <span className="fieldDescription plaCardDescription">{description}</span>
            <span className="fieldCouncilAction plaCardAction">Explore Domain</span>
          </span>
        </a>
      ))}
    </div>
  );
};
