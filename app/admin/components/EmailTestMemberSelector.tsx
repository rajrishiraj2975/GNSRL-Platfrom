"use client";

import { Check, Search, X } from "lucide-react";
import { KeyboardEvent, useEffect, useId, useState } from "react";
import { searchAdminEmailTestRecipients } from "../api";
import type { EmailTestRecipient } from "../types";

type Props = {
  onSelect: (member: EmailTestRecipient | null) => void;
  selected: EmailTestRecipient | null;
  token: string;
};

export const EmailTestMemberSelector = ({ onSelect, selected, token }: Props) => {
  const inputId = useId();
  const listboxId = useId();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<EmailTestRecipient[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setError("");
      void searchAdminEmailTestRecipients(query.trim(), token)
        .then((result) => {
          if (!active) return;
          setItems(result.items);
          setActiveIndex(result.items.length ? 0 : -1);
        })
        .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Members could not be searched"); })
        .finally(() => { if (active) setIsLoading(false); });
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, token]);

  const chooseMember = (member: EmailTestRecipient) => {
    onSelect(member);
    setQuery("");
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setIsOpen(true);
      if (!items.length) return;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((current) => {
        if (current < 0) return direction === 1 ? 0 : items.length - 1;
        return (current + direction + items.length) % items.length;
      });
      return;
    }
    if (event.key === "Enter" && isOpen && activeIndex >= 0) {
      const activeMember = items[activeIndex];
      if (activeMember) {
        event.preventDefault();
        chooseMember(activeMember);
      }
    }
  };

  const activeMember = items[activeIndex];
  const activeOptionId = isOpen && activeMember ? `${listboxId}-option-${activeMember.id}` : undefined;

  return <div className="emailTestMemberSelector">
    <label htmlFor={inputId}>Test recipient Member</label>
    <p>Search by member name, Membership ID, or Registration E-mail. Select exactly one member for this test.</p>
    <div className="emailTestMemberSearch"><Search /><input
      autoComplete="off"
      aria-activedescendant={activeOptionId}
      aria-autocomplete="list"
      aria-controls={listboxId}
      aria-expanded={isOpen && !selected}
      id={inputId}
      onChange={(event) => { setQuery(event.target.value); setItems([]); setIsOpen(true); setActiveIndex(-1); onSelect(null); }}
      onFocus={() => setIsOpen(true)}
      onKeyDown={handleKeyDown}
      placeholder={selected ? "Search to choose a different member" : "Search active members"}
      role="combobox"
      type="search"
      value={query}
    /></div>
    {selected ? <div className="emailTestMemberSelected" role="status">
      <Check />
      <span><strong>{selected.full_name}</strong><small>Membership ID: {selected.membership_id}</small><small>Registration E-mail: {selected.email}</small></span>
      <button aria-label={`Clear selected member ${selected.full_name}`} onClick={() => { onSelect(null); setQuery(""); setIsOpen(true); setActiveIndex(0); }} type="button"><X /></button>
    </div> : null}
    {isOpen && !selected ? <div aria-label="Matching test recipient members" className="emailTestMemberResults" id={listboxId} role="listbox">
      {isLoading ? <p>Searching members…</p> : null}
      {error ? <p className="adminError" role="alert">{error}</p> : null}
      {!isLoading && !error && items.length ? <ul role="presentation">
        {items.map((member, index) => <li key={member.id} role="presentation"><button
          aria-selected={activeIndex === index}
          className={activeIndex === index ? "active" : ""}
          id={`${listboxId}-option-${member.id}`}
          onClick={() => chooseMember(member)}
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={() => setActiveIndex(index)}
          role="option"
          tabIndex={-1}
          type="button"
        >
          <span><strong>{member.full_name}</strong><small>Membership ID: {member.membership_id}</small></span>
          <span><small>Registration E-mail</small><em>{member.email}</em></span>
        </button></li>)}
      </ul> : null}
      {!isLoading && !error && !items.length ? <p>No active member matches this search.</p> : null}
    </div> : null}
  </div>;
};
