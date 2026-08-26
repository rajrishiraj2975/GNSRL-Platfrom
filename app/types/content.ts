export type IconName =
  | "activity"
  | "bot"
  | "box"
  | "brain"
  | "briefcase"
  | "check"
  | "compass"
  | "cpu"
  | "database"
  | "dna"
  | "flask"
  | "graduation"
  | "handshake"
  | "landmark"
  | "network"
  | "question"
  | "scale"
  | "sparkles"
  | "star"
  | "target"
  | "user"
  | "users"
  | "waveform";

export type ContentCard = {
  icon: IconName;
  title: string;
  description: string;
};

export type LabelledIcon = {
  icon: IconName;
  label: string;
};

export type NavigationItem = {
  label: string;
  href: string;
};

export type ResearchField = ContentCard & {
  pageHref: string;
};

export type SocialLink = {
  platform: "instagram" | "linkedin" | "x" | "youtube";
  label: string;
  href: string;
  isVisible: boolean;
};

export type LegalLink = {
  title: string;
  href: string;
  contentKey: "accessibility" | "privacy" | "terms";
  isVisible: boolean;
};
