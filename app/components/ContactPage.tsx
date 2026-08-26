"use client";

import { useEffect, useState } from "react";
import { getPublicSettings } from "../lib/publicSettings";
import type { PublicContact } from "../types/managedContent";
import { CallToActionSection } from "./CallToActionSection";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

export const ContactPage = () => {
  const [contact, setContact] = useState<PublicContact | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    getPublicSettings()
      .then((settings) => setContact(settings.contact))
      .catch(() => setHasFailed(true));
  }, []);

  const hasVisibleContact = contact?.show_address || contact?.show_email || contact?.show_mobile;

  return (
    <>
      <section className="managedDetailHero">
        <SiteHeader />
        <div className="shell managedDetailHeading"><div className="eyebrow">CONTACT GNSRL</div><h1>Start a conversation.</h1><p>Reach the research community through the contact details currently published by GNSRL.</p></div>
      </section>
      <main className="publicPage contentSection shell managedDetailBody">
        <div className="contactCard">
          {contact?.show_address && <p><strong>Address</strong><br />{contact.address}</p>}
          {contact?.show_email && <p><strong>Email</strong><br /><a href={`mailto:${contact.email}`}>{contact.email}</a></p>}
          {contact?.show_mobile && <p><strong>Mobile</strong><br /><a href={`tel:${contact.mobile}`}>{contact.mobile}</a></p>}
          {contact?.response_note && <p>{contact.response_note}</p>}
          {contact && !hasVisibleContact && <p>Contact details are currently not published.</p>}
          {!contact && !hasFailed && <p>Loading contact details…</p>}
          {hasFailed && <p>Contact details are temporarily unavailable. Please try again shortly.</p>}
        </div>
      </main>
      <CallToActionSection />
      <SiteFooter />
    </>
  );
};
