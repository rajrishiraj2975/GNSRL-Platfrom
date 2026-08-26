"use client";

import { useEffect, useState } from "react";
import { apiRoot } from "../config/api";
import type { PublicTeamMember } from "../types/team";
import { LoadingImage } from "./LoadingImage";

type TeamMemberGridProps = {
  placement: "about" | "team";
  showMeetTeamLink?: boolean;
};

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

export const TeamMemberGrid = ({ placement, showMeetTeamLink = false }: TeamMemberGridProps) => {
  const [members, setMembers] = useState<PublicTeamMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const limit = placement === "about" ? 8 : 1000;
    fetch(`${apiRoot}/public/team-members?placement=${placement}&limit=${limit}`)
      .then((response) => response.ok ? response.json() : [])
      .then((records: PublicTeamMember[]) => setMembers(records))
      .catch(() => setMembers([]))
      .finally(() => setIsLoading(false));
  }, [placement]);

  return (
    <>
      {isLoading ? (
        <div className="teamMemberGrid plaGrid plaGridFour" aria-label="Loading team members">
          {Array.from({ length: placement === "about" ? 8 : 4 }, (_, index) => <div className="teamMemberSkeleton" key={index} />)}
        </div>
      ) : members.length ? (
        <div className="teamMemberGrid plaGrid plaGridFour">
          {members.map((member) => (
            <article className="teamMemberCard plaCard plaHoverStandard" key={member.id}>
              {member.profile_image_url ? (
                <LoadingImage className="teamMemberImage plaCardImage" src={member.profile_image_url} alt={member.full_name} width={720} height={720} />
              ) : (
                <div className="teamMemberImageFallback plaCardImage" aria-hidden="true"><span>{initials(member.full_name)}</span></div>
              )}
              <div className="teamMemberBody plaCardBody">
                <h3 className="teamMemberName plaCardTitle">{member.full_name}</h3>
                <p className="teamMemberRole">{member.gnsrl_role || "GNSRL Member"}</p>
                <p className="teamMemberBio plaCardDescription">{member.short_bio || "Contributing to interdisciplinary research across cognition, technology and society."}</p>
                {member.linkedin_url ? <a className="teamMemberLinkedIn plaCardAction" href={member.linkedin_url} rel="noreferrer" target="_blank">LinkedIn <span aria-hidden="true">↗</span></a> : <span className="teamMemberLinkedIn teamMemberLinkedInUnavailable plaCardAction">LinkedIn</span>}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="teamMemberEmpty">Team profiles will appear here soon.</div>
      )}
      {showMeetTeamLink && !isLoading && members.length > 0 && <div className="teamMemberFooter"><a className="button primaryButton" href="/team">Meet the Team</a></div>}
    </>
  );
};
