"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiRoot } from "../config/api";
import { defaultMembershipForm, membershipSectionTabLabel, type MembershipFormField, type MembershipFormSettings } from "../data/membershipForm";
import { subscribeToAdminChanges } from "../lib/adminChangeSignal";

export const MembershipApplicationForm = () => {
  const [settings, setSettings] = useState<MembershipFormSettings>(defaultMembershipForm);
  const [requestedPathway, setRequestedPathway] = useState("");
  const [message, setMessage] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeSection, setActiveSection] = useState(0);

  useEffect(() => {
    let isActive = true;
    let hasLoaded = false;
    const requested = new URLSearchParams(window.location.search).get("pathway") ?? "";
    const loadSettings = () => fetch(`${apiRoot}/public/membership-form`, { cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Unable to load form")))
      .then((loadedSettings: MembershipFormSettings) => {
        if (!isActive) return;
        hasLoaded = true;
        setSettings(loadedSettings);
        setRequestedPathway(requested);
      })
      .catch(() => {
        if (isActive && !hasLoaded) {
          setSettings(defaultMembershipForm);
          setRequestedPathway(requested);
        }
      });
    void loadSettings();
    const unsubscribe = subscribeToAdminChanges(({ path }) => {
      if (path === "/admin/membership-form") void loadSettings();
    });
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadSettings();
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      isActive = false;
      unsubscribe();
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const firstInvalidSection = settings.sections.findIndex((_, index) => !validateSection(form, index, false));
    if (firstInvalidSection >= 0) {
      setActiveSection(firstInvalidSection);
      window.requestAnimationFrame(() => validateSection(form, firstInvalidSection, true));
      return;
    }
    const formData = new FormData(form);
    const values = Object.fromEntries(settings.sections.flatMap((section) => section.fields).map((field) => [
      field.id,
      field.type === "multiselect" ? formData.getAll(field.id).map(String) : formData.get(field.id) ?? "",
    ]));
    setIsSubmitting(true);
    setMessage("");
    setIsSuccess(false);
    try {
      const response = await fetch(`${apiRoot}/public/membership-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: values }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.detail ?? "Unable to submit the application");
      setMessage(`${settings.confirmation} Reference #${result.id}.`);
      setIsSuccess(true);
      form.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to submit");
    } finally {
      setIsSubmitting(false);
    }
  };

  const validateSection = (form: HTMLFormElement, sectionIndex: number, report: boolean) => {
    const fieldset = form.querySelector<HTMLFieldSetElement>(`.membershipApplicationSections > fieldset:nth-child(${sectionIndex + 1})`);
    if (!fieldset) return true;
    fieldset.querySelectorAll<HTMLInputElement>("[data-multiselect-group]").forEach((groupLead) => {
      const name = groupLead.name;
      const checked = [...fieldset.querySelectorAll<HTMLInputElement>(`input[name="${CSS.escape(name)}"]`)].some((input) => input.checked);
      groupLead.setCustomValidity(checked || !groupLead.dataset.required ? "" : "Select at least one option.");
    });
    const fields = [...fieldset.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select")];
    const firstInvalidField = fields.find((field) => !field.checkValidity());
    if (report) firstInvalidField?.reportValidity();
    return !firstInvalidField;
  };

  const renderField = (field: MembershipFormField) => {
    const requiredMark = field.required ? <sup aria-label="required">*</sup> : null;
    const help = field.helpText ? <small className="membershipFieldHelp">{field.helpText}</small> : null;
    if (field.type === "checkbox") {
      return (
        <label className="membershipConsentField" key={field.id}>
          <input name={field.id} required={field.required} type="checkbox" value="Accepted" />
          <span>{field.label}{requiredMark}{help}</span>
        </label>
      );
    }

    const label = <span>{field.label}{requiredMark}</span>;
    if (field.type === "textarea") {
      return <label className="membershipApplicationField membershipLongField" key={field.id}>{label}{help}<textarea name={field.id} required={field.required} rows={5} placeholder={field.placeholder} /></label>;
    }
    if (field.type === "select") {
      const selected = field.id === "membership_type" && field.options?.includes(requestedPathway) ? requestedPathway : "";
      return (
        <label className="membershipApplicationField" key={`${field.id}-${selected}`}>
          {label}{help}
          <select name={field.id} required={field.required} defaultValue={selected}>
            <option value="" disabled>Select an option</option>
            {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      );
    }
    if (field.type === "radio" || field.type === "multiselect") {
      const selected = field.id === "membership_type" && field.options?.includes(requestedPathway) ? requestedPathway : "";
      return (
        <fieldset className="membershipChoiceField membershipLongField" key={`${field.id}-${selected}`}>
          <legend>{field.label}{requiredMark}</legend>
          {help}
          <div className="membershipChoiceOptions">
            {(field.options ?? []).map((option, optionIndex) => (
              <label key={option}>
                <input
                  data-multiselect-group={field.type === "multiselect" && optionIndex === 0 ? "true" : undefined}
                  data-required={field.type === "multiselect" && field.required && optionIndex === 0 ? "true" : undefined}
                  defaultChecked={field.type === "radio" && option === selected}
                  name={field.id}
                  onChange={(event) => {
                    if (field.type === "multiselect") {
                      const first = event.currentTarget.form?.querySelector<HTMLInputElement>(`input[name="${CSS.escape(field.id)}"][data-multiselect-group]`);
                      first?.setCustomValidity("");
                    }
                  }}
                  required={field.type === "radio" && field.required}
                  type={field.type === "radio" ? "radio" : "checkbox"}
                  value={option}
                />
                <span>{option}</span>
              </label>
            ))}
          </div>
        </fieldset>
      );
    }
    return <label className="membershipApplicationField" key={field.id}>{label}{help}<input name={field.id} required={field.required} type={field.type} placeholder={field.placeholder} /></label>;
  };

  return (
    <form className="membershipApplicationForm" noValidate onSubmit={handleSubmit}>
      <div className="membershipApplicationFormHeading">
        <div className="eyebrow">YOUR APPLICATION</div>
        <h2>{settings.title}</h2>
        <p>{settings.introduction}</p>
        <p className="membershipRequiredLegend">Fields marked with a red <strong>*</strong> are mandatory.</p>
      </div>
      <div aria-label="Membership application sections" className="membershipApplicationSectionTabs" role="tablist">{settings.sections.map((section, index) => <button aria-controls={`membership-panel-${section.id}`} aria-selected={activeSection === index} className={activeSection === index ? "active" : ""} id={`membership-tab-${section.id}`} key={section.id} onClick={() => setActiveSection(index)} role="tab" type="button">{index + 1}. {membershipSectionTabLabel(section.title)}</button>)}</div>
      <div className="membershipApplicationSections">
        {settings.sections.map((section, sectionIndex) => (
          <fieldset aria-labelledby={`membership-tab-${section.id}`} className={activeSection === sectionIndex ? "active" : ""} id={`membership-panel-${section.id}`} key={section.id} role="tabpanel">
            <legend><strong>{section.title}</strong><small>{section.description}</small></legend>
            <div className="membershipApplicationFields">{section.fields.map(renderField)}</div>
          </fieldset>
        ))}
      </div>
      <div className="membershipApplicationSubmit">
        <p>Fields marked with a red * are mandatory. Your information is used only to assess and respond to this application.</p>
        <div className="membershipApplicationNavigation">{activeSection > 0 ? <button className="button secondaryButton" onClick={() => setActiveSection((index) => index - 1)} type="button">Previous</button> : null}{activeSection < settings.sections.length - 1 ? <button className="button primaryButton" onClick={(event) => { const form = event.currentTarget.form; if (form && validateSection(form, activeSection, true)) setActiveSection((index) => index + 1); }} type="button">Review next tab</button> : <button className="button primaryButton" disabled={isSubmitting || !settings.isOpen} type="submit">
          {!settings.isOpen ? "Applications Currently Closed" : isSubmitting ? "Submitting…" : settings.submitLabel}
        </button>}</div>
      </div>
      {message && <div className={isSuccess ? "membershipApplicationNotice success" : "membershipApplicationNotice"} role="status">{message}</div>}
    </form>
  );
};
