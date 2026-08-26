import type { CouncilStep } from "../types/council";
import { LineIcon } from "./LineIcon";

type CouncilSequenceProps = {
  steps: CouncilStep[];
};

export const CouncilSequence = ({ steps }: CouncilSequenceProps) => (
  <div className="councilSequence">
    {steps.map(({ icon, label }, stepIndex) => (
      <div
        className={`sequenceStep${stepIndex === steps.length - 1 ? " sequenceStepLast" : ""}`}
        key={label}
      >
        <span><LineIcon name={icon} size={32} /></span>
        <strong>{label}</strong>
        {stepIndex < steps.length - 1 && <i className="sequenceConnector" aria-hidden="true" />}
      </div>
    ))}
  </div>
);
