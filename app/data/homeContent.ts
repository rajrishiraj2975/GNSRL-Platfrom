import type {
  ContentCard,
  LabelledIcon,
  LegalLink,
  NavigationItem,
  ResearchField,
  SocialLink,
} from "../types/content";

export const navigationItems: NavigationItem[] = [
  { label: "Research", href: "/research" },
  { label: "Domains", href: "/domains" },
  { label: "Programs", href: "/programs" },
  { label: "Library", href: "/publications" },
  { label: "Membership", href: "/membership" },
  { label: "Partnerships", href: "/partnerships" },
];

export const researchFields: ResearchField[] = [
  { icon: "scale", title: "Neuro Rights", description: "Protect mental privacy, cognitive liberty and neurodiversity in the digital age.", pageHref: "/domains/neuro-rights" },
  { icon: "activity", title: "AI + Biosensing", description: "Build trustworthy AI with ethical biosensing and human centred data.", pageHref: "/domains/ai-biosensing" },
  { icon: "brain", title: "Digital Psychology", description: "Understand minds online to foster wellbeing and digital flourishing.", pageHref: "/domains/digital-psychology" },
  { icon: "bot", title: "Robotics + Human Machine Interaction", description: "Design intuitive systems that extend human abilities.", pageHref: "/domains/robotics-neuro-embodied-systems" },
  { icon: "database", title: "NeuroData", description: "Advance transparent, secure and open neuroscience data infrastructures.", pageHref: "/domains/neurodata" },
  { icon: "dna", title: "Multiomics + Cognitive Health", description: "Integrate biological data across multiple layers to improve brain health.", pageHref: "/domains/multiomics-cognitive-health" },
];

export const signalItems: LabelledIcon[] = [
  { icon: "user", label: "Human behaviour" },
  { icon: "waveform", label: "Biological signals" },
  { icon: "cpu", label: "AI interpretation" },
  { icon: "check", label: "Decisions" },
  { icon: "users", label: "Society" },
];

export const processItems: LabelledIcon[] = [
  { icon: "question", label: "Question" },
  { icon: "network", label: "Domain" },
  { icon: "flask", label: "Program" },
  { icon: "activity", label: "Evidence" },
  { icon: "box", label: "Framework" },
  { icon: "target", label: "Impact" },
];

export const pathways: ContentCard[] = [
  { icon: "graduation", title: "Researchers", description: "Join projects, access mentorship and build your research path." },
  { icon: "landmark", title: "Universities", description: "Partner on programs and create student opportunities together." },
  { icon: "briefcase", title: "Industry + Policy", description: "Collaborate to shape ethical, responsible innovation and policy." },
];

export const participationSteps: ContentCard[] = [
  { icon: "compass", title: "Explore", description: "Discover topics, projects and communities." },
  { icon: "users", title: "Connect", description: "Find mentors, peers and collaborative spaces." },
  { icon: "sparkles", title: "Contribute", description: "Join projects, share ideas and create value." },
  { icon: "star", title: "Lead", description: "Guide initiatives and shape what’s next." },
];

export const footerLinkColumns: string[][] = [
  ["About", "Our Team", "Contact"],
  ["Research", "Domains", "Library"],
  ["Programs", "Membership", "Partners"],
  ["Insights"],
];

export const socialLinks: SocialLink[] = [
  { platform: "linkedin", label: "LinkedIn", href: "#", isVisible: true },
  { platform: "x", label: "X", href: "#", isVisible: true },
  { platform: "youtube", label: "YouTube", href: "#", isVisible: true },
  { platform: "instagram", label: "Instagram", href: "#", isVisible: true },
];

export const legalLinks: LegalLink[] = [
  { title: "Privacy", href: "/legal/privacy", contentKey: "privacy", isVisible: true },
  { title: "Terms", href: "/legal/terms", contentKey: "terms", isVisible: true },
  { title: "Accessibility", href: "/legal/accessibility", contentKey: "accessibility", isVisible: true },
];
