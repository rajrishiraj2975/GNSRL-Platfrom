export const programDomainOptions = [
  "Neurodata Governance",
  "AI + Biosensing",
  "Digital Psychology",
  "Multiomics + Cognitive Health",
  "Neuro Rights",
  "Robotics + Embodiment",
] as const;

export type ProgramDomain = (typeof programDomainOptions)[number];

export const defaultProgramDomainsBySlug: Record<string, ProgramDomain[]> = {
  "neurodata-governance": ["Neurodata Governance", "Neuro Rights"],
  "ai-biosensing": ["AI + Biosensing", "Neurodata Governance"],
  "digital-psychology": ["Digital Psychology", "Neuro Rights"],
  "multiomics-cognitive-health": ["Multiomics + Cognitive Health", "AI + Biosensing"],
  "neuro-rights": ["Neuro Rights", "Neurodata Governance"],
  "robotics-embodiment": ["Robotics + Embodiment", "AI + Biosensing"],
  "public-wellbeing": ["Digital Psychology", "Multiomics + Cognitive Health", "Neuro Rights"],
  "responsible-innovation-policy": ["Neuro Rights", "Neurodata Governance", "Robotics + Embodiment"],
};

export const defaultPublicationCategories = [
  "Research Paper",
  "Journal Article",
  "Review Article",
  "Working Paper",
  "Technical Note",
  "Policy Paper",
] as const;

export const defaultPublicationCategoryBySlug: Record<string, (typeof defaultPublicationCategories)[number]> = {
  "cognitive-liberty-intelligent-systems": "Research Paper",
  "governing-neurodata-research-systems": "Policy Paper",
  "accountable-ai-biosensing": "Review Article",
  "digital-environments-human-wellbeing": "Journal Article",
  "multiomics-pathways-cognitive-health": "Research Paper",
  "robotics-embodiment-human-agency": "Working Paper",
  "public-trust-emerging-neurotechnology": "Policy Paper",
  "evidence-responsible-policy": "Review Article",
};
