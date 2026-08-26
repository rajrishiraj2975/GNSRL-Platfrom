import type { SocialLink } from "../types/content";

type SocialIconButtonProps = {
  socialLink: SocialLink;
};

export const SocialIconButton = ({
  socialLink: { href, label, platform },
}: SocialIconButtonProps) => (
  <a className="socialIconButton" href={href} aria-label={label} target="_blank" rel="noreferrer">
    {platform === "linkedin" && <span aria-hidden="true">in</span>}
    {platform === "youtube" && <span aria-hidden="true">▶</span>}
    {platform === "instagram" && <span aria-hidden="true">◎</span>}
    {platform === "x" && <span aria-hidden="true">𝕏</span>}
  </a>
);
