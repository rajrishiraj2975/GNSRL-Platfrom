"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiRoot } from "../config/api";
import { getPublicSettings } from "../lib/publicSettings";
import type { PublicContact } from "../types/managedContent";

const fallbackOptions = [
  "General enquiry",
  "Research collaboration",
  "Programs",
  "Publications",
  "Membership",
  "Partnerships",
  "Institutional engagement",
  "Media and interviews",
  "Other",
];

const emptyContact: PublicContact = {
  address: "",
  mobile: "",
  email: "",
  response_note: "We usually respond within 3 to 5 working days.",
  interest_options: fallbackOptions.map((label, index) => ({ id: `interest_${index + 1}`, label, is_enabled: true })),
  show_address: false,
  show_mobile: false,
  show_email: false,
};

const initialForm = {
  full_name: "",
  mobile: "",
  email: "",
  area_of_interest: "",
  description: "",
  website: "",
};

export const JoinContactSection = () => {
  const [contact, setContact] = useState(emptyContact);
  const [form, setForm] = useState(initialForm);
  const [phase, setPhase] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    getPublicSettings()
      .then((settings) => setContact({ ...emptyContact, ...settings.contact }))
      .catch(() => setContact(emptyContact));
  }, []);

  const interests = useMemo(() => {
    const enabled = contact.interest_options.filter((option) => option.is_enabled && option.label.trim());
    return enabled.length ? enabled : emptyContact.interest_options;
  }, [contact.interest_options]);

  const update = (field: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (phase !== "idle") {
      setPhase("idle");
      setMessage("");
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPhase("sending");
    setMessage("");
    try {
      const response = await fetch(`${apiRoot}/public/contact-enquiries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await response.json().catch(() => ({ detail: "Your enquiry could not be sent." }));
      if (!response.ok) throw new Error(payload.detail ?? "Your enquiry could not be sent.");
      setForm(initialForm);
      setPhase("sent");
      setMessage("Thank you. Your enquiry has reached GNSRL. We will contact you with the clearest next step.");
    } catch (error) {
      setPhase("error");
      setMessage(error instanceof Error ? error.message : "Your enquiry could not be sent. Please try again.");
    }
  };

  const hasPublishedDetails = contact.show_address || contact.show_mobile || contact.show_email;

  return (
    <section className="joinContactSection" id="contact-gnsrl">
      <div className="shell joinSectionContent">
        <div className="joinSectionIntro">
          <div><div className="eyebrow">CONTACT GNSRL</div><h2>Start with what matters to you.</h2></div>
          <p>Share your question, interest or proposed collaboration. We will route it to the right GNSRL team.</p>
        </div>
        <div className="joinContactGrid">
          <aside className="joinContactDetails" aria-label="GNSRL contact details">
            <div className="joinContactDetailsHeading"><span>DIRECT CONTACT</span><h3>Reach GNSRL.</h3><p>Use the form or the published contact details below.</p></div>
            <div className="joinContactDetailsList">
              {contact.show_address && contact.address && <div><span>Address</span><p>{contact.address}</p></div>}
              {contact.show_mobile && contact.mobile && <div><span>Mobile</span><a href={`tel:${contact.mobile}`}>{contact.mobile}</a></div>}
              {contact.show_email && contact.email && <div><span>Email</span><a href={`mailto:${contact.email}`}>{contact.email}</a></div>}
              {!hasPublishedDetails && <p className="joinContactUnavailable">Contact details are being updated. You can still send an enquiry through the form.</p>}
            </div>
            {contact.response_note && <p className="joinResponseNote">{contact.response_note}</p>}
          </aside>
          <form className="joinContactForm" onSubmit={submit}>
            <div className="joinFormGrid">
              <label htmlFor="join-name"><span className="joinRequiredLabel">Name <sup aria-label="required">*</sup></span><input id="join-name" autoComplete="name" maxLength={180} required value={form.full_name} onChange={(event) => update("full_name", event.target.value)} /></label>
              <label htmlFor="join-mobile"><span className="joinRequiredLabel">Mobile number <sup aria-label="required">*</sup></span><input id="join-mobile" autoComplete="tel" inputMode="tel" maxLength={80} required type="tel" value={form.mobile} onChange={(event) => update("mobile", event.target.value)} /></label>
              <label htmlFor="join-email"><span className="joinRequiredLabel">Email address <sup aria-label="required">*</sup></span><input id="join-email" autoComplete="email" maxLength={160} required type="email" value={form.email} onChange={(event) => update("email", event.target.value)} /></label>
              <label htmlFor="join-interest"><span className="joinRequiredLabel">Area of interest <sup aria-label="required">*</sup></span><select id="join-interest" required value={form.area_of_interest} onChange={(event) => update("area_of_interest", event.target.value)}><option value="">Select an area</option>{interests.map((option) => <option key={option.id} value={option.label}>{option.label}</option>)}</select></label>
              <label className="joinDescriptionField" htmlFor="join-description"><span className="joinRequiredLabel">Description <sup aria-label="required">*</sup></span><textarea id="join-description" maxLength={5000} minLength={10} placeholder="Tell us what you would like to explore, contribute or build with GNSRL." required rows={4} value={form.description} onChange={(event) => update("description", event.target.value)} /></label>
              <label className="joinHoneypot" aria-hidden="true" htmlFor="join-website">Website<input id="join-website" autoComplete="off" tabIndex={-1} value={form.website} onChange={(event) => update("website", event.target.value)} /></label>
            </div>
            <div className="joinFormFooter">
              <p>By submitting this form, you agree that GNSRL may use the information provided to respond to your enquiry. <Link href="/legal/privacy">View the Privacy Policy.</Link></p>
              <button className="button primaryButton" disabled={phase === "sending"} type="submit">{phase === "sending" ? "Sending…" : "Send enquiry"}</button>
            </div>
            <p className={`joinFormMessage ${phase === "error" ? "error" : ""}`.trim()} aria-live="polite">{message}</p>
          </form>
        </div>
      </div>
    </section>
  );
};
