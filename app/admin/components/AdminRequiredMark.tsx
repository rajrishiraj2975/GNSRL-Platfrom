import type { ReactNode } from "react";

export const AdminRequiredMark = () => (
  <span aria-label="required" className="adminRequiredMark" title="Required field">*</span>
);

export const AdminRequiredLabel = ({ children }: { children: ReactNode }) => (
  <span className="adminRequiredLabel">{children}<AdminRequiredMark /></span>
);
