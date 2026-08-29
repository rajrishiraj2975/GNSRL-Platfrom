"use client";

import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { searchLibraryAuthorMembers } from "../api";
import type { LibraryAuthorMember, PublicationAuthor } from "../types";
import { AdminRequiredLabel } from "./AdminRequiredMark";

type Props = {
  authors: PublicationAuthor[];
  token: string;
  onChange: (authors: PublicationAuthor[]) => void;
};

const externalAuthor = (): PublicationAuthor => ({
  id: crypto.randomUUID(),
  source: "external",
  member_id: null,
  name: "",
  affiliation: "",
});

export const PublicationAuthorsEditor = ({ authors, token, onChange }: Props) => {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [members, setMembers] = useState<LibraryAuthorMember[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      void searchLibraryAuthorMembers(query.trim(), token)
        .then((result) => { if (active) setMembers(result.items); })
        .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Members could not be searched"); })
        .finally(() => { if (active) setLoading(false); });
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [open, query, token]);

  const addMember = (member: LibraryAuthorMember) => {
    if (authors.some((author) => author.source === "member" && author.member_id === member.id)) {
      setError(`${member.full_name} is already in the author list.`);
      return;
    }
    onChange([...authors, {
      id: `member-${member.id}`,
      source: "member",
      member_id: member.id,
      name: member.full_name,
      affiliation: member.organization,
    }]);
    setQuery("");
    setMembers([]);
    setOpen(false);
    setError("");
  };

  const update = (id: string, changes: Partial<PublicationAuthor>) => onChange(
    authors.map((author) => author.id === id ? { ...author, ...changes } : author),
  );
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= authors.length) return;
    const ordered = [...authors];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    onChange(ordered);
  };

  return <section className="publicationAuthorsEditor" aria-labelledby={`${searchId}-heading`}>
    <div className="publicationAuthorsHeading">
      <div><span>AUTHORSHIP</span><h3 id={`${searchId}-heading`}>Authors and affiliations</h3></div>
      <p>Add authors in publication order. Select active GNSRL members or add an external author. Every author requires an affiliation.</p>
    </div>
    <div className="publicationAuthorAddControls">
      <div className="publicationMemberSearch" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
        <label htmlFor={searchId}>Find a GNSRL member</label>
        <div><Search aria-hidden="true" /><input
          autoComplete="off"
          aria-controls={`${searchId}-results`}
          aria-expanded={open}
          aria-autocomplete="list"
          id={searchId}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
          placeholder="Name, Membership ID or organization"
          role="combobox"
          type="search"
          value={query}
        /></div>
        {open ? <div aria-label="Matching active GNSRL members" className="publicationMemberResults" id={`${searchId}-results`} role="listbox">
          {loading ? <p>Searching members…</p> : null}
          {error ? <p className="adminError" role="alert">{error}</p> : null}
          {!loading && !error ? members.map((member) => <button aria-selected="false" key={member.id} onMouseDown={(event) => event.preventDefault()} onClick={() => addMember(member)} role="option" type="button">
            <span><strong>{member.full_name}</strong><small>{member.membership_id}</small></span>
            <em>{member.organization || "Affiliation must be entered"}</em>
          </button>) : null}
          {!loading && !error && !members.length ? <p>No active member matches this search.</p> : null}
        </div> : null}
      </div>
      <button className="secondary publicationExternalAuthorButton" onClick={() => onChange([...authors, externalAuthor()])} type="button"><Plus />Add External Author</button>
    </div>
    <div className="publicationAuthorList">
      {authors.map((author, index) => <article key={author.id}>
        <div className="publicationAuthorOrder"><strong>{index + 1}</strong><span>{author.source === "member" ? "GNSRL Member" : "External Author"}</span></div>
        <label><AdminRequiredLabel>Author name</AdminRequiredLabel><input readOnly={author.source === "member"} required value={author.name} onChange={(event) => update(author.id, { name: event.target.value })} /></label>
        <label><AdminRequiredLabel>Affiliation</AdminRequiredLabel><input required value={author.affiliation} onChange={(event) => update(author.id, { affiliation: event.target.value })} placeholder="University, institute, organization or independent researcher" /></label>
        <div className="publicationAuthorActions">
          <button aria-label={`Move ${author.name || `author ${index + 1}`} earlier`} disabled={index === 0} onClick={() => move(index, -1)} type="button"><ArrowUp /></button>
          <button aria-label={`Move ${author.name || `author ${index + 1}`} later`} disabled={index === authors.length - 1} onClick={() => move(index, 1)} type="button"><ArrowDown /></button>
          <button aria-label={`Remove ${author.name || `author ${index + 1}`}`} className="dangerIconButton" onClick={() => onChange(authors.filter((candidate) => candidate.id !== author.id))} type="button"><Trash2 /></button>
        </div>
      </article>)}
      {!authors.length ? <p className="adminEmpty">No authors added. Add at least one GNSRL member or external author.</p> : null}
    </div>
  </section>;
};
