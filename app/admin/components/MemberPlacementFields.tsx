"use client";

import type { ReactNode } from "react";
import type { MembershipRecord } from "../types";

export type PublicVisibility = "about" | "team" | "none";

type MemberPlacementFieldsProps = {
  action?: ReactNode;
  aboutMembers?: MembershipRecord[];
  currentMemberId?: number;
  disabled?: boolean;
  onChange: (visibility: PublicVisibility) => void;
  onReplacementChange?: (memberId: number | null) => void;
  replacementMemberId?: number | null;
  visibility: PublicVisibility;
};

export const MemberPlacementFields = ({
  action,
  aboutMembers = [],
  currentMemberId,
  disabled = false,
  onChange,
  onReplacementChange,
  replacementMemberId = null,
  visibility,
}: MemberPlacementFieldsProps) => {
  const replaceableAboutMembers = aboutMembers.filter((member) => member.id !== currentMemberId);
  const currentIsAbout = aboutMembers.some((member) => member.id === currentMemberId);
  const needsReplacement = visibility === "about" && !currentIsAbout && replaceableAboutMembers.length >= 8;

  return (
    <fieldset className="memberPlacementFields memberVisibilityFields" disabled={disabled}>
      <legend>Public page visibility</legend>
      <label className="memberPlacementPage">Display on
        <select
          value={visibility}
          onChange={(event) => {
            const nextVisibility = event.target.value as PublicVisibility;
            onChange(nextVisibility);
            if (nextVisibility !== "about") onReplacementChange?.(null);
          }}
        >
          <option value="none">Not Displayed</option>
          <option value="about">About + Team</option>
          <option value="team">Team Only</option>
        </select>
        <small>About members automatically occupy the first positions on the Team page.</small>
      </label>
      {needsReplacement ? (
        <label className="memberReplacementChoice">Move an About member to Team Only
          <select
            required
            value={replacementMemberId ?? ""}
            onChange={(event) => onReplacementChange?.(event.target.value ? Number(event.target.value) : null)}
          >
            <option value="">Select the member to replace</option>
            {replaceableAboutMembers.map((member) => (
              <option key={member.id} value={member.id}>{member.full_name}</option>
            ))}
          </select>
          <small>The About page is full. The selected member will remain visible on the Team page.</small>
        </label>
      ) : null}
      <div className="memberPlacementCode">
        <span>Result</span>
        <strong>{visibility === "about" ? "About + Team" : visibility === "team" ? "Team Only" : "Not Displayed"}</strong>
        <small>Changes publish immediately and do not require profile approval.</small>
      </div>
      {action}
    </fieldset>
  );
};
