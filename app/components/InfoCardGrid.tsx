import type { InfoCardItem } from "../types/platform";
import { LineIcon } from "./LineIcon";

type InfoCardGridProps = {
  items: InfoCardItem[];
  className?: string;
};

export const InfoCardGrid = ({
  items,
  className = "",
}: InfoCardGridProps) => (
  <div className={`infoCardGrid ${className}`.trim()}>
    {items.map(({ icon, title, description, href = "#", action }) => (
      <article className="plaCard" key={title}>
        <span className="plaCardImage plaCardIcon"><LineIcon name={icon} size={44} /></span>
        <h3 className="plaCardTitle">{title}</h3>
        <p className="plaCardDescription">{description}</p>
        {action && <a className="plaCardAction" href={href}>{action}</a>}
      </article>
    ))}
  </div>
);
