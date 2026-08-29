export type PublicLegalPage = {
  slug: string;
  title: string;
  content: string;
  is_visible: boolean;
};

export type PublicSocialLink = {
  platform: "instagram" | "linkedin" | "x" | "youtube";
  url: string;
  is_visible: boolean;
};

export type PublicContact = {
  address: string;
  mobile: string;
  email: string;
  response_note: string;
  interest_options: Array<{
    id: string;
    label: string;
    is_enabled: boolean;
  }>;
  show_address: boolean;
  show_mobile: boolean;
  show_email: boolean;
};

export type ContactEnquiry = {
  id: number;
  full_name: string;
  mobile: string;
  email: string;
  area_of_interest: string;
  description: string;
  status: "new" | "in_review" | "responded" | "archived";
  submitted_at: string;
};

export type PublicSettings = {
  contact: PublicContact;
  legal: PublicLegalPage[];
  social: PublicSocialLink[];
};

export type PublicContentEntry = {
  id: number;
  kind: "program" | "publication" | "insight";
  slug: string;
  header: string;
  image_url: string;
  description: string;
  content: string;
  external_url: string;
  content_type?: "" | "interview" | "news" | "perspective" | "update";
  interview_format?: "" | "video" | "q-and-a";
  author_name?: string;
  author_role?: string;
  interviewer_name?: string;
  published_at?: string;
  duration_label?: string;
  topic?: string;
  is_featured?: boolean;
  display_order?: number;
  domains?: string[];
  category_id?: number | null;
  category_name?: string;
  publication_mode?: "hosted" | "external";
  download_url?: string;
  doi?: string;
  journal_title?: string;
  volume?: string;
  issue?: string;
  page_range?: string;
  license_label?: string;
  peer_review_status?: string;
  affiliations?: string;
  publication_authors?: Array<{
    id: string;
    source: "member" | "external";
    member_id: number | null;
    name: string;
    affiliation: string;
  }>;
  keywords?: string[];
  citation_text?: string;
  data_availability?: string;
  ethics_statement?: string;
  author_contributions?: string;
  funding_statement?: string;
  conflict_statement?: string;
  acknowledgements?: string;
  references_html?: string;
  preparation_status?: "uploaded" | "extracted" | "validated" | "approved" | "published";
};
