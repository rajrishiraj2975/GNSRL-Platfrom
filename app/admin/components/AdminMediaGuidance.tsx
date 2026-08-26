type AdminMediaGuidanceProps = {
  context?: "content" | "insight" | "profile" | "partner";
};

const dimensions = {
  content: "Recommended: 1600 × 900 px",
  insight: "Card standard: 1200 × 1200 px · other shapes are automatically cropped safely",
  profile: "Recommended: 1200 × 1200 px",
  partner: "Recommended: 1200 × 600 px",
};

export const AdminMediaGuidance = ({ context = "content" }: AdminMediaGuidanceProps) => (
  <small className="adminMediaGuidance">{dimensions[context]} · JPG, PNG or WebP · maximum 4 MB</small>
);
