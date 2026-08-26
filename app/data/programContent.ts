import type { PublicContentEntry } from "../types/managedContent";
import { programImages } from "./imageAssets";

export const defaultPrograms: PublicContentEntry[] = [
  { id: -1, kind: "program", slug: "neurodata-governance", header: "Neurodata Governance", image_url: programImages.cardNeurodata.fallback, description: "Building trusted approaches to how neurological and cognitive data is collected, used and governed.", content: "", external_url: "/domains" },
  { id: -2, kind: "program", slug: "ai-biosensing", header: "AI and Biosensing", image_url: programImages.cardBiosensing.fallback, description: "Connecting biosignals, responsible AI and human centred evidence across disciplines.", content: "", external_url: "/domains" },
  { id: -3, kind: "program", slug: "digital-psychology", header: "Digital Psychology", image_url: programImages.cardDigitalPsychology.fallback, description: "Studying how digital systems shape cognition, behaviour, emotion and wellbeing.", content: "", external_url: "/domains" },
  { id: -4, kind: "program", slug: "multiomics-cognitive-health", header: "Multiomics and Cognitive Health", image_url: programImages.cardMultiomics.fallback, description: "Bringing biological layers together to understand cognition and improve brain health.", content: "", external_url: "/domains" },
  { id: -5, kind: "program", slug: "neuro-rights", header: "Neuro Rights", image_url: programImages.cardNeuroRights.fallback, description: "Advancing cognitive liberty, mental privacy and responsible neurotechnology governance.", content: "", external_url: "/domains" },
  { id: -6, kind: "program", slug: "robotics-embodiment", header: "Robotics and Embodiment", image_url: programImages.cardRobotics.fallback, description: "Exploring adaptive systems that interact responsibly with people and the physical world.", content: "", external_url: "/domains" },
  { id: -7, kind: "program", slug: "public-wellbeing", header: "Public Wellbeing", image_url: programImages.cardWellbeing.fallback, description: "Translating connected research into inclusive outcomes for communities and society.", content: "", external_url: "/research" },
  { id: -8, kind: "program", slug: "responsible-innovation-policy", header: "Responsible Innovation and Policy", image_url: programImages.cardPolicy.fallback, description: "Turning evidence into accountable frameworks for technology, institutions and public policy.", content: "", external_url: "/partnerships" },
];
