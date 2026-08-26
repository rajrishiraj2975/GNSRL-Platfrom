import type { CouncilConnection, CouncilContentCard } from "../types/council";
import { LineIcon } from "./LineIcon";

type DomainDetailCardGridProps = {
  cards: CouncilContentCard[];
  className?: string;
};

type DomainConnectionGridProps = {
  connections: CouncilConnection[];
};

export const DomainDetailCardGrid = ({
  cards,
  className = "",
}: DomainDetailCardGridProps) => (
  <div className={`domainDetailCardGrid plaGrid plaGridFour ${className}`.trim()}>
    {cards.map(({ description, icon, title }) => (
      <article className="domainDetailCard plaCard plaHoverStandard" key={title} tabIndex={0}>
        <div className="domainDetailCardIcon plaCardIcon">
          <LineIcon name={icon} size={42} />
        </div>
        <div className="domainDetailCardBody plaCardBody">
          <h3 className="plaCardTitle">{title}</h3>
          <p className="plaCardDescription">{description}</p>
        </div>
      </article>
    ))}
  </div>
);

export const DomainConnectionGrid = ({ connections }: DomainConnectionGridProps) => (
  <div className="domainDetailCardGrid domainConnectionGrid plaGrid plaGridFour">
    {connections.map(({ description, href, name }) => (
      <a className="domainDetailCard domainConnectionCard plaCard plaHoverStandard" href={href} key={name}>
        <div className="domainDetailCardIcon plaCardIcon">
          <LineIcon name="network" size={42} />
        </div>
        <div className="domainDetailCardBody plaCardBody">
          <h3 className="plaCardTitle">{name}</h3>
          <p className="plaCardDescription">{description}</p>
          <span className="plaCardAction">Explore domain</span>
        </div>
      </a>
    ))}
  </div>
);
