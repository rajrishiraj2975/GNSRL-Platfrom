import {
  Activity,
  AudioWaveform,
  Bot,
  Box,
  BrainCircuit,
  BriefcaseBusiness,
  CircleCheck,
  CircleHelp,
  Compass,
  Cpu,
  Database,
  Dna,
  FlaskConical,
  GraduationCap,
  Handshake,
  Landmark,
  Network,
  Scale,
  Sparkles,
  Star,
  Target,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { IconName } from "../types/content";

const iconComponents: Record<IconName, LucideIcon> = {
  activity: Activity,
  bot: Bot,
  box: Box,
  brain: BrainCircuit,
  briefcase: BriefcaseBusiness,
  check: CircleCheck,
  compass: Compass,
  cpu: Cpu,
  database: Database,
  dna: Dna,
  flask: FlaskConical,
  graduation: GraduationCap,
  handshake: Handshake,
  landmark: Landmark,
  network: Network,
  question: CircleHelp,
  scale: Scale,
  sparkles: Sparkles,
  star: Star,
  target: Target,
  user: UserRound,
  users: UsersRound,
  waveform: AudioWaveform,
};

type LineIconProps = {
  name: IconName;
  size?: number;
  strokeWidth?: number;
};

export const LineIcon = ({
  name,
  size = 32,
  strokeWidth = 1.5,
}: LineIconProps) => {
  const IconComponent = iconComponents[name];

  return <IconComponent aria-hidden="true" size={size} strokeWidth={strokeWidth} />;
};
