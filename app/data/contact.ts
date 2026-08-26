export type ContactInterestOption = {
  id: string;
  label: string;
  is_enabled: boolean;
};

export const defaultContactInterestOptions: ContactInterestOption[] = [
  { id: "general", label: "General enquiry", is_enabled: true },
  { id: "research", label: "Research collaboration", is_enabled: true },
  { id: "programs", label: "Programs", is_enabled: true },
  { id: "publications", label: "Publications", is_enabled: true },
  { id: "membership", label: "Membership", is_enabled: true },
  { id: "partnerships", label: "Partnerships", is_enabled: true },
  { id: "institutions", label: "Institutional engagement", is_enabled: true },
  { id: "media", label: "Media and interviews", is_enabled: true },
  { id: "other", label: "Other", is_enabled: true },
];
