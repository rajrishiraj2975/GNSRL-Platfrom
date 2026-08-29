"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpDown, ChevronDown, ChevronUp, GripVertical, Pencil, RotateCcw, Trash2, UserRoundCheck, UserRoundX } from "lucide-react";
import { createAdminResource, deleteAdminResource, getAdminResource, updateAdminResource, uploadAdminImage } from "../api";
import type { AdminPermission, MemberProfileDraft, MembershipRecord } from "../types";
import { AdminMediaGuidance } from "./AdminMediaGuidance";
import { validateAdminImage } from "../media";
import { LoadingImage } from "../../components/LoadingImage";
import { MemberPlacementFields, type PublicVisibility } from "./MemberPlacementFields";

type MembersPanelProps = { isSuperAdmin: boolean; permissions: AdminPermission[]; token: string };
type MemberTab = "existing" | "about" | "team" | "admins" | "inactive";
type MemberSort = "id" | "date";
type SortOrder = "asc" | "desc";
type PublicList = "about" | "team";
type MemberTabCounts = Record<MemberTab, number>;

const membershipStatusLabels: Record<MembershipRecord["membership_status"], string> = {
  active: "Active", near_renewal: "Near Renewal", expired: "Expired",
  deactivated: "Deactivated", deleted: "Deleted",
};
const visibilityLabels: Record<PublicVisibility, string> = {
  about: "About + Team", team: "Team Only", none: "Not Displayed",
};
const domainOptions = ["Neurodata Governance", "AI and Biosensing", "Digital Psychology", "Multiomics and Cognitive Health", "Neuro Rights", "Robotics and Embodiment"];
const tabs: Array<{ id: MemberTab; label: string; superAdminOnly?: boolean }> = [
  { id: "existing", label: "Members" },
  { id: "about", label: "About" },
  { id: "team", label: "Team" },
  { id: "admins", label: "Admins", superAdminOnly: true },
  { id: "inactive", label: "Inactive" },
];
const resetWorkspaceScroll = () => window.requestAnimationFrame(() => document.querySelector<HTMLElement>(".adminWorkspace")?.scrollTo({ top: 0 }));

const moveItem = <T,>(items: T[], from: number, to: number) => {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

export const MembersPanel = ({ isSuperAdmin, permissions, token }: MembersPanelProps) => {
  const [activeTab, setActiveTab] = useState<MemberTab>("existing");
  const [members, setMembers] = useState<MembershipRecord[]>([]);
  const [inheritedAbout, setInheritedAbout] = useState<MembershipRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState<MemberProfileDraft | null>(null);
  const [registrationEmail, setRegistrationEmail] = useState("");
  const [publicVisibility, setPublicVisibility] = useState<PublicVisibility>("none");
  const [replacementMemberId, setReplacementMemberId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [recoveringId, setRecoveringId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [appliedSortBy, setAppliedSortBy] = useState<MemberSort>("id");
  const [appliedSortOrder, setAppliedSortOrder] = useState<SortOrder>("asc");
  const [isVisibilitySaving, setIsVisibilitySaving] = useState(false);
  const [isOrderSaving, setIsOrderSaving] = useState(false);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [tabCounts, setTabCounts] = useState<MemberTabCounts>({ existing: 0, about: 0, team: 0, admins: 0, inactive: 0 });
  const canManageVisibility = isSuperAdmin || permissions.includes("membership.profile.manage_visibility");
  const canApproveProfiles = isSuperAdmin || permissions.includes("membership.profile.approve");

  const loadMemberCounts = useCallback(async () => {
    try {
      const [existing, about, teamOnly, admins, inactive] = await Promise.all([
        getAdminResource<MembershipRecord[]>("/admin/members?status=existing", token),
        getAdminResource<MembershipRecord[]>("/admin/members?status=about", token),
        getAdminResource<MembershipRecord[]>("/admin/members?status=team", token),
        isSuperAdmin ? getAdminResource<MembershipRecord[]>("/admin/members?status=admins", token) : Promise.resolve([]),
        getAdminResource<MembershipRecord[]>("/admin/members?status=inactive", token),
      ]);
      setTabCounts({
        existing: existing.length,
        about: about.length,
        team: about.length + teamOnly.length,
        admins: admins.length,
        inactive: inactive.length,
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Member totals could not be loaded");
    }
  }, [isSuperAdmin, token]);

  const loadMembers = useCallback(async () => {
    try {
      if (activeTab === "team") {
        const [teamOnly, about] = await Promise.all([
          getAdminResource<MembershipRecord[]>("/admin/members?status=team", token),
          getAdminResource<MembershipRecord[]>("/admin/members?status=about", token),
        ]);
        setMembers(teamOnly);
        setInheritedAbout(about);
        return;
      }
      const parameters = new URLSearchParams({
        status: activeTab,
        sort_by: appliedSortBy,
        sort_order: appliedSortOrder,
      });
      setMembers(await getAdminResource<MembershipRecord[]>(`/admin/members?${parameters.toString()}`, token));
      setInheritedAbout([]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Members could not be loaded");
    }
  }, [activeTab, appliedSortBy, appliedSortOrder, token]);

  // The asynchronous loader synchronizes this panel with persisted Admin data.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadMembers(); }, [loadMembers]);
  // Data loading is intentionally synchronized with the active member view.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadMemberCounts(); }, [loadMemberCounts]);

  const selected = useMemo(
    () => [...members, ...inheritedAbout].find(({ id }) => id === selectedId) ?? null,
    [members, inheritedAbout, selectedId],
  );
  const currentAboutMembers = useMemo(
    () => activeTab === "about" ? members : activeTab === "team" ? inheritedAbout : members.filter((member) => member.show_on_about),
    [activeTab, inheritedAbout, members],
  );

  const sortMembersBy = (nextSortBy: MemberSort) => {
    const nextSortOrder = nextSortBy === appliedSortBy && appliedSortOrder === "asc" ? "desc" : "asc";
    setAppliedSortBy(nextSortBy);
    setAppliedSortOrder(nextSortOrder);
  };

  const editMember = (member: MembershipRecord) => {
    setSelectedId(member.id);
    setRegistrationEmail(member.email);
    setDraft({
      profile_image_url: member.profile_image_url, gnsrl_role: member.gnsrl_role,
      short_bio: member.short_bio, linkedin_url: member.linkedin_url, mobile: member.mobile,
      region: member.region, current_role: member.current_role, organization: member.organization,
      pathway: member.pathway, research_domains: member.research_domains,
    });
    setPublicVisibility(member.public_visibility);
    setReplacementMemberId(null);
    setMessage("");
    resetWorkspaceScroll();
  };

  const closeEditor = () => {
    setSelectedId(null); setDraft(null); setRegistrationEmail(""); setReplacementMemberId(null); resetWorkspaceScroll();
  };

  const saveProfile = async () => {
    if (!selected || !draft) return;
    setIsSaving(true); setMessage("");
    try {
      const email = registrationEmail.trim().toLowerCase();
      const emailChanged = isSuperAdmin && email !== selected.email.toLowerCase();
      if (emailChanged) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid Registration E-mail Address.");
        await updateAdminResource<{ email: string }, MembershipRecord>(`/admin/members/${selected.id}/email`, token, { email });
      }
      const saved = await updateAdminResource<MemberProfileDraft, MembershipRecord>(`/admin/members/${selected.id}/profile`, token, draft);
      await loadMembers(); editMember(saved);
      const profileMessage = saved.profile_status === "pending_approval" ? "Profile change saved and sent for approval." : "Profile updated and published.";
      setMessage(emailChanged ? `Registration E-mail and profile updated. ${profileMessage}` : profileMessage);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to save this profile"); }
    finally { setIsSaving(false); }
  };

  const approveProfile = async () => {
    if (!selected || !canApproveProfiles) return;
    try {
      const saved = await createAdminResource<undefined, MembershipRecord>(`/admin/members/${selected.id}/profile/approve`, token);
      await loadMembers(); editMember(saved); setMessage("Profile change approved and published.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Profile approval failed"); }
  };

  const applyPublicVisibility = async () => {
    if (!selected || !canManageVisibility) return;
    setIsVisibilitySaving(true); setMessage("");
    try {
      await updateAdminResource<object, MembershipRecord>(`/admin/members/${selected.id}/visibility`, token, {
        public_visibility: publicVisibility, replace_member_id: replacementMemberId,
      });
      await loadMembers(); await loadMemberCounts(); closeEditor();
      setMessage(`${selected.full_name} is now ${visibilityLabels[publicVisibility]}. The public pages were updated immediately.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Public visibility could not be applied"); }
    finally { setIsVisibilitySaving(false); }
  };

  const saveOrder = async (list: PublicList, next: MembershipRecord[]) => {
    if (!canManageVisibility) return;
    const previous = members;
    setMembers(next); setIsOrderSaving(true); setMessage("");
    try {
      await updateAdminResource<object, { status: string }>(`/admin/member-lists/${list}/order`, token, { member_ids: next.map(({ id }) => id) });
      setMessage(`${list === "about" ? "About" : "Team-only"} display order updated immediately.`);
    } catch (error) {
      setMembers(previous);
      setMessage(error instanceof Error ? error.message : "Display order could not be updated");
    } finally { setIsOrderSaving(false); setDraggingId(null); }
  };

  const moveOrderedMember = (index: number, nextIndex: number) => {
    if (activeTab !== "about" && activeTab !== "team") return;
    const next = moveItem(members, index, nextIndex);
    if (next !== members) void saveOrder(activeTab, next);
  };

  const dropOrderedMember = (targetId: number) => {
    if (draggingId === null || draggingId === targetId || (activeTab !== "about" && activeTab !== "team")) return;
    const from = members.findIndex(({ id }) => id === draggingId);
    const to = members.findIndex(({ id }) => id === targetId);
    const next = moveItem(members, from, to);
    if (next !== members) void saveOrder(activeTab, next);
  };

  const uploadProfileImage = async (file?: File) => {
    if (!file || !draft) return;
    setIsUploading(true); setMessage("");
    try {
      validateAdminImage(file);
      const uploaded = await uploadAdminImage(file, token);
      setDraft({ ...draft, profile_image_url: uploaded.url });
      setMessage("Image uploaded. Save the profile to publish it.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to upload this image"); }
    finally { setIsUploading(false); }
  };

  const deleteMember = async (member: MembershipRecord) => {
    if (!window.confirm(`Delete ${member.full_name} (${member.membership_id})?\n\nThe record and history will remain in Inactive.`)) return;
    setDeletingId(member.id); setMessage("");
    try {
      await deleteAdminResource<{ status: string }>(`/admin/members/${member.id}`, token);
      setMembers((current) => current.filter(({ id }) => id !== member.id));
      await loadMemberCounts();
      if (selectedId === member.id) closeEditor();
      setMessage(`${member.full_name} was moved to Inactive with Deleted status.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to delete this member"); }
    finally { setDeletingId(null); }
  };

  const recoverMember = async (member: MembershipRecord) => {
    if (!window.confirm(`Recover ${member.full_name} with Membership ID ${member.membership_id}?\n\nThe same record and ID will be restored as inactive. Public visibility and previous Admin access will remain disabled until separately reviewed.`)) return;
    setRecoveringId(member.id); setMessage("");
    try {
      const recovered = await createAdminResource<undefined, MembershipRecord>(`/admin/members/${member.id}/restore`, token);
      setMembers((current) => current.map((item) => item.id === recovered.id ? recovered : item));
      await loadMemberCounts();
      setMessage(recovered.membership_status === "expired"
        ? `${member.full_name} was recovered with the same Membership ID ${member.membership_id}. The membership remains Expired and must be renewed.`
        : `${member.full_name} was recovered with the same Membership ID ${member.membership_id}. Reactivate the membership after review.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to recover this member"); }
    finally { setRecoveringId(null); }
  };

  const toggleActivation = async (member: MembershipRecord, keepEditorOpen = false) => {
    const nextActive = !member.is_active;
    let reason = "";
    if (!nextActive) {
      const supplied = window.prompt(`Why is ${member.full_name}'s membership being deactivated?`);
      if (supplied === null) return;
      reason = supplied.trim();
      if (reason.length < 3) { setMessage("Enter a clear deactivation reason before continuing."); return; }
    }
    if (!window.confirm(nextActive ? `Reactivate ${member.full_name}'s membership?` : `Deactivate ${member.full_name}'s membership?\n\nReason: ${reason}`)) return;
    setTogglingId(member.id); setMessage("");
    try {
      const saved = await updateAdminResource<object, MembershipRecord>(`/admin/members/${member.id}/activation`, token, { is_active: nextActive, reason });
      if (keepEditorOpen) {
        setMembers((current) => current.map((item) => item.id === saved.id ? saved : item));
        editMember(saved);
      } else {
        setMembers((current) => current.filter(({ id }) => id !== member.id));
      }
      await loadMemberCounts();
      setMessage(`${member.full_name}'s membership and login were ${nextActive ? "reactivated" : "deactivated"}.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Membership status could not be changed"); }
    finally { setTogglingId(null); }
  };

  const memberOrderRow = (member: MembershipRecord, index: number, locked = false) => (
    <article
      className={`memberOrderRow${draggingId === member.id ? " dragging" : ""}${locked ? " locked" : ""}`}
      draggable={!locked && canManageVisibility && !isOrderSaving}
      key={member.id}
      onDragEnd={() => setDraggingId(null)}
      onDragOver={(event) => { if (!locked) event.preventDefault(); }}
      onDragStart={() => setDraggingId(member.id)}
      onDrop={() => dropOrderedMember(member.id)}
    >
      <span className="memberOrderHandle" aria-hidden="true">{locked ? index + 1 : <GripVertical />}</span>
      <span className="memberAdminPhoto">{member.profile_image_url ? <LoadingImage alt="" src={member.profile_image_url} /> : <i>{member.full_name.slice(0, 1)}</i>}</span>
      <strong>{member.full_name}<small>{member.membership_id} · {member.gnsrl_role || member.current_role}</small></strong>
      <span className="memberOrderVisibility">{locked ? "Inherited from About" : visibilityLabels[member.public_visibility]}</span>
      <div className="memberOrderActions">
        {!locked ? <>
          <button aria-label={`Move ${member.full_name} up`} disabled={!canManageVisibility || index === 0 || isOrderSaving} onClick={() => moveOrderedMember(index, index - 1)} type="button"><ChevronUp /></button>
          <button aria-label={`Move ${member.full_name} down`} disabled={!canManageVisibility || index === members.length - 1 || isOrderSaving} onClick={() => moveOrderedMember(index, index + 1)} type="button"><ChevronDown /></button>
        </> : null}
        <button aria-label={`Edit ${member.full_name}`} onClick={() => editMember(member)} type="button"><Pencil /></button>
      </div>
    </article>
  );

  return (
    <section className={`adminPanel${selected ? " memberEditorActive" : ""}`}>
      {!selected ? <div className="adminPanelHeading"><div><span>MEMBERSHIP + TEAM</span><h1>Members</h1></div><p>Manage records, public visibility and the exact order shown on About and Team pages.</p></div> : null}
      <div className="adminSubTabs">{tabs.filter((tab) => isSuperAdmin || !tab.superAdminOnly).map((tab) => <button className={!selected && activeTab === tab.id ? "active" : ""} key={tab.id} onClick={() => { setMessage(""); closeEditor(); setActiveTab(tab.id); }} type="button">{tab.label} ({tabCounts[tab.id]})</button>)}{selected ? <button className="active adminRecordWorkspaceTab" type="button">Edit Member<small>{selected.membership_id}</small></button> : null}</div>

      {!selected && !["about", "team"].includes(activeTab) ? <div className="memberTable memberDataTable adminDataTable">
        <div className="memberTableHeader adminDataHeader"><span>Photo</span><span><button aria-label={`Sort by Membership ID, ${appliedSortBy === "id" ? `currently ${appliedSortOrder === "asc" ? "ascending" : "descending"}` : "not currently sorted"}`} className={`memberColumnSort${appliedSortBy === "id" ? " active" : ""}`} onClick={() => sortMembersBy("id")} title="Sort by Membership ID" type="button">Membership ID{appliedSortBy === "id" ? appliedSortOrder === "asc" ? <ChevronUp /> : <ChevronDown /> : <ArrowUpDown />}</button></span><span>Member</span>{activeTab === "admins" ? <><span>Admin Role</span><span>Login</span><span>End Date</span><span>Status</span></> : activeTab === "inactive" ? <><span><button aria-label={`Sort by Member Since, ${appliedSortBy === "date" ? `currently ${appliedSortOrder === "asc" ? "ascending" : "descending"}` : "not currently sorted"}`} className={`memberColumnSort${appliedSortBy === "date" ? " active" : ""}`} onClick={() => sortMembersBy("date")} title="Sort by Member Since" type="button">Member Since{appliedSortBy === "date" ? appliedSortOrder === "asc" ? <ChevronUp /> : <ChevronDown /> : <ArrowUpDown />}</button></span><span>End Date</span><span>Details</span><span>Status</span></> : <><span><button aria-label={`Sort by Member Since, ${appliedSortBy === "date" ? `currently ${appliedSortOrder === "asc" ? "ascending" : "descending"}` : "not currently sorted"}`} className={`memberColumnSort${appliedSortBy === "date" ? " active" : ""}`} onClick={() => sortMembersBy("date")} title="Sort by Member Since" type="button">Member Since{appliedSortBy === "date" ? appliedSortOrder === "asc" ? <ChevronUp /> : <ChevronDown /> : <ArrowUpDown />}</button></span><span>Renewed On</span><span>End Date</span><span>Public Display</span></>}<span>Actions</span></div>
        {members.map((member) => <article key={member.id}>
          <span className="memberAdminPhoto">{member.profile_image_url ? <LoadingImage alt="" src={member.profile_image_url} /> : <i>{member.full_name.slice(0, 1)}</i>}</span>
          <strong>{member.membership_id}</strong>
          <span className="memberIdentity"><i aria-hidden="true" className={`memberStatusDot ${member.membership_status}`} title={membershipStatusLabels[member.membership_status]} /><span>{member.full_name}<small>{member.email}</small></span></span>
          {activeTab === "admins" ? <><span className="memberAdminRoles">{member.admin_roles.length ? member.admin_roles.map((role) => <small key={role}>{role}</small>) : <small>No role assigned</small>}</span><span className={`memberLoginState${member.admin_login_active ? " active" : ""}`}>{member.admin_login_active ? "Enabled" : "Disabled"}</span><span>{member.end_date}</span><span className="memberListStatus"><i className={`memberStatusDot ${member.membership_status}`} />{membershipStatusLabels[member.membership_status]}</span></> : activeTab === "inactive" ? <><span>{member.start_date}</span><span>{member.end_date}</span><span className="memberInactiveDetail">{member.membership_status === "deactivated" ? member.deactivation_reason || "Manually deactivated" : member.membership_status === "deleted" ? `Deleted ${member.deleted_at || ""}` : "Membership ended"}</span><span className="memberListStatus"><i className={`memberStatusDot ${member.membership_status}`} />{membershipStatusLabels[member.membership_status]}</span></> : <><span>{member.start_date}</span><span>{member.renewed_on || "—"}</span><span>{member.end_date}</span><span className="memberPositionCell"><strong>{visibilityLabels[member.public_visibility]}</strong><small>{member.public_visibility === "about" ? "Shown first on Team" : member.public_visibility === "team" ? "Team page only" : "Hidden publicly"}</small></span></>}
          <div className="adminRowActions">{member.is_deleted ? <>
            {isSuperAdmin ? <button aria-label={`Recover ${member.full_name} with the same Membership ID`} disabled={recoveringId === member.id} onClick={() => void recoverMember(member)} title={`Recover ${member.membership_id}`} type="button"><RotateCcw /></button> : null}
          </> : <>
            <button aria-label={`Edit ${member.full_name}`} onClick={() => editMember(member)} title={`Edit ${member.full_name}`} type="button"><Pencil /></button>
            {isSuperAdmin && member.membership_status !== "expired" && !member.admin_is_super_admin ? <button aria-label={`${member.is_active ? "Deactivate" : "Activate"} ${member.full_name}`} disabled={togglingId === member.id} onClick={() => void toggleActivation(member)} type="button">{member.is_active ? <UserRoundX /> : <UserRoundCheck />}</button> : null}
            {isSuperAdmin && !member.admin_is_super_admin ? <button aria-label={`Delete ${member.full_name}`} className="dangerIconButton" disabled={deletingId === member.id} onClick={() => void deleteMember(member)} type="button"><Trash2 /></button> : null}
          </>}</div>
        </article>)}
      </div> : null}

      {!selected && activeTab === "about" ? <div className="memberOrderBoard">
        <header><div><h2>About Page Order</h2><p>Maximum 8 members. Drag a row or use the arrow buttons. This same order becomes the first 8 positions on Team.</p></div><strong>{members.length}/8</strong></header>
        <div className="memberOrderList">{members.map((member, index) => memberOrderRow(member, index))}</div>
      </div> : null}

      {!selected && activeTab === "team" ? <div className="memberOrderBoard">
        <section className="memberOrderSection inherited"><header><div><h2>Inherited from About Page</h2><p>These members always appear first. Reorder them from the About Page List.</p></div><strong>{inheritedAbout.length}</strong></header><div className="memberOrderList">{inheritedAbout.map((member, index) => memberOrderRow(member, index, true))}</div></section>
        <section className="memberOrderSection"><header><div><h2>Team Only Order</h2><p>Drag a row or use the arrow buttons to set the order after the About members.</p></div><strong>{members.length}</strong></header><div className="memberOrderList">{members.map((member, index) => memberOrderRow(member, index))}</div></section>
      </div> : null}

      {!selected && !members.length && activeTab !== "team" ? <p className="adminEmpty">No members found in this list.</p> : null}

      {selected && draft ? <div className="memberProfileEditor">
        <div className="memberProfileEditorHeading"><div><span>MEMBER PROFILE</span><h2>{selected.full_name}</h2></div><div className="memberProfileEditorControls">{isSuperAdmin && !["expired", "deleted"].includes(selected.membership_status) ? <label className={`memberActivationSwitch${selected.is_active ? " active" : ""}`}><span>{selected.is_active ? "Active member" : "Member inactive"}<small>{selected.admin_login_available ? "Admin login follows this setting" : "Membership access"}</small></span><input aria-label={`${selected.is_active ? "Deactivate" : "Activate"} ${selected.full_name}`} checked={selected.is_active} disabled={togglingId === selected.id || selected.admin_is_super_admin} onChange={() => void toggleActivation(selected, true)} type="checkbox" /><i /></label> : null}<span className={`memberStatusBadge ${selected.membership_status}`}><i className={`memberStatusDot ${selected.membership_status}`} />{membershipStatusLabels[selected.membership_status]}</span><button type="button" onClick={() => { closeEditor(); void loadMembers(); }}>Back to Members</button></div></div>
        <div className="memberProfileEditorGrid">
          <div className="memberProfileMedia">
            <span className="memberProfileMediaLabel">Profile image</span>
            <div className="memberProfilePreview">{draft.profile_image_url ? <LoadingImage alt={`${selected.full_name} profile preview`} src={draft.profile_image_url} /> : <span>No photo</span>}</div>
            <label className="memberImageUpload">Upload profile image<input type="file" accept="image/png,image/jpeg,image/webp" disabled={isUploading} onChange={(event) => void uploadProfileImage(event.target.files?.[0])} /><span>{isUploading ? "Uploading…" : "Choose image"}</span></label>
            <AdminMediaGuidance context="profile" />
          </div>
          <div className="memberProfileFields">
            <label className="memberRegistrationEmail">Registration E-mail<input aria-label="Registration E-mail" onChange={(event) => setRegistrationEmail(event.target.value)} readOnly={!isSuperAdmin} type="email" value={registrationEmail} /><small>{isSuperAdmin ? "Super Admin only · also updates the linked login E-mail." : "Only the Super Admin can change this E-mail."}</small></label>
            <label className="memberProfileImageUrl">Profile image URL<input value={draft.profile_image_url} onChange={(event) => setDraft({ ...draft, profile_image_url: event.target.value })} /><small>Updated automatically when a profile image is uploaded.</small></label>
            <label>GNSRL Designation<input value={draft.gnsrl_role} onChange={(event) => setDraft({ ...draft, gnsrl_role: event.target.value })} maxLength={160} /></label>
            <label>Current professional role<input value={draft.current_role} onChange={(event) => setDraft({ ...draft, current_role: event.target.value })} maxLength={160} /></label>
            <label>Organization<input value={draft.organization} onChange={(event) => setDraft({ ...draft, organization: event.target.value })} maxLength={200} /></label>
            <label>Region<input value={draft.region} onChange={(event) => setDraft({ ...draft, region: event.target.value })} maxLength={160} /></label>
            <label>Mobile<input value={draft.mobile} onChange={(event) => setDraft({ ...draft, mobile: event.target.value })} maxLength={80} /></label>
            <label>Membership pathway<input value={draft.pathway} onChange={(event) => setDraft({ ...draft, pathway: event.target.value })} maxLength={120} /></label>
            <label className="memberProfileLinkedIn">LinkedIn URL<input value={draft.linkedin_url} onChange={(event) => setDraft({ ...draft, linkedin_url: event.target.value })} maxLength={1000} /></label>
            <label className="memberProfileBio">Short bio<textarea rows={2} value={draft.short_bio} onChange={(event) => setDraft({ ...draft, short_bio: event.target.value })} maxLength={600} /></label>
          </div>
        </div>
        <div className="memberProfileLowerGrid">
          {(selected.membership_status === "active" || selected.membership_status === "near_renewal") && canManageVisibility ? <div className="memberPositionWorkspace">
            <MemberPlacementFields action={<div className="memberPlacementAction"><span>Action</span><button className="memberPositionApply" disabled={isVisibilitySaving} onClick={() => void applyPublicVisibility()} type="button">{isVisibilitySaving ? "Applying…" : "Apply Public Visibility"}</button><small>Applies the selected public display position.</small></div>} aboutMembers={currentAboutMembers} currentMemberId={selected.id} disabled={isVisibilitySaving} onChange={setPublicVisibility} onReplacementChange={setReplacementMemberId} replacementMemberId={replacementMemberId} visibility={publicVisibility} />
            <p>Visibility changes publish immediately without approval. Use the About and Team list tabs to change display order.</p>
          </div> : null}
          <fieldset className="memberDomainChoices"><legend>Research domains</legend>{domainOptions.map((domain) => <label key={domain}><input checked={draft.research_domains.includes(domain)} onChange={(event) => setDraft({ ...draft, research_domains: event.target.checked ? [...draft.research_domains, domain] : draft.research_domains.filter((item) => item !== domain) })} type="checkbox" />{domain}</label>)}</fieldset>
        </div>
        <div className="memberProfileActions"><button disabled={isSaving} onClick={() => void saveProfile()} type="button">{isSaving ? "Saving…" : canApproveProfiles ? "Save Changes" : "Save for Approval"}</button>{selected.profile_status === "pending_approval" && canApproveProfiles ? <button className="secondary" onClick={() => void approveProfile()} type="button">Approve Profile Change</button> : null}</div>
      </div> : null}
      {message ? <div className="adminNotice">{message}</div> : null}
    </section>
  );
};
