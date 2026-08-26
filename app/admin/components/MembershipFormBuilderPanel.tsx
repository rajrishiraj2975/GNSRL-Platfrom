"use client";

import { useEffect, useState } from "react";
import { getAdminResource, updateAdminResource } from "../api";
import type { MembershipFormField, MembershipFormSection, MembershipFormSettings } from "../types";
import { membershipSectionTabLabel } from "../../data/membershipForm";

type MembershipFormBuilderPanelProps = { token: string };

const moveItem = <Item,>(items: Item[], from: number, to: number) => {
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

const hasOptions = (type: MembershipFormField["type"]) => ["select", "radio", "multiselect"].includes(type);

const newField = (): MembershipFormField => ({
  id: `custom_${Date.now()}`,
  label: "New field",
  type: "text",
  required: false,
  placeholder: "",
  options: [],
});

export const MembershipFormBuilderPanel = ({ token }: MembershipFormBuilderPanelProps) => {
  const [form, setForm] = useState<MembershipFormSettings | null>(null);
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [activeSection, setActiveSection] = useState(0);

  useEffect(() => {
    getAdminResource<MembershipFormSettings>("/admin/membership-form", token)
      .then(setForm)
      .catch((error) => setMessage(error.message));
  }, [token]);

  const updateSection = (sectionIndex: number, patch: Partial<MembershipFormSection>) => {
    if (!form) return;
    const sections = form.sections.map((section, index) => index === sectionIndex ? { ...section, ...patch } : section);
    setForm({ ...form, sections });
  };

  const updateField = (sectionIndex: number, fieldIndex: number, patch: Partial<MembershipFormField>) => {
    if (!form) return;
    const fields = form.sections[sectionIndex].fields.map((field, index) => index === fieldIndex ? { ...field, ...patch } : field);
    updateSection(sectionIndex, { fields });
  };

  const save = async () => {
    if (!form) return;
    setIsSaving(true);
    setMessage("");
    try {
      const saved = await updateAdminResource<MembershipFormSettings, MembershipFormSettings>("/admin/membership-form", token, form);
      setForm(saved);
      setMessage("Membership application form saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save the form");
    } finally {
      setIsSaving(false);
    }
  };

  if (!form) return <section className="adminPanel"><div className="adminNotice">{message || "Loading membership form…"}</div></section>;

  return (
    <section className="adminPanel membershipFormBuilder">
      <div className="adminPanelHeading">
        <div><span>MEMBERSHIP</span><h1>Become a Member Form</h1></div>
        <p>Create the live public application as clear sections and fields. First Name, Last Name and E-mail remain protected because membership review requires them.</p>
      </div>

      <div className="membershipFormSettings">
        <label>Form title<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
        <label>Introduction<textarea rows={3} value={form.introduction} onChange={(event) => setForm({ ...form, introduction: event.target.value })} /></label>
        <label>Confirmation message<textarea rows={3} value={form.confirmation} onChange={(event) => setForm({ ...form, confirmation: event.target.value })} /></label>
        <label>Submit button label<input value={form.submitLabel} onChange={(event) => setForm({ ...form, submitLabel: event.target.value })} /></label>
        <label className="membershipFormOpen"><input type="checkbox" checked={form.isOpen} onChange={(event) => setForm({ ...form, isOpen: event.target.checked })} />Accept new membership applications</label>
      </div>

      <div className="adminSubTabs membershipBuilderTabs">{form.sections.map((section, index) => <button className={activeSection === index ? "active" : ""} key={section.id} onClick={() => setActiveSection(index)} type="button">{index + 1}. {membershipSectionTabLabel(section.title)}</button>)}</div>
      <div className="membershipBuilderSections">
        {form.sections.map((section, sectionIndex) => (
          <article className={activeSection === sectionIndex ? "membershipBuilderSection active" : "membershipBuilderSection"} key={section.id}>
            <div className="membershipBuilderSectionHeading">
              <strong>Section {sectionIndex + 1}</strong>
              <div>
                <button type="button" onClick={() => setForm({ ...form, sections: moveItem(form.sections, sectionIndex, sectionIndex - 1) })} disabled={sectionIndex === 0}>Move up</button>
                <button type="button" onClick={() => setForm({ ...form, sections: moveItem(form.sections, sectionIndex, sectionIndex + 1) })} disabled={sectionIndex === form.sections.length - 1}>Move down</button>
                <button type="button" className="dangerButton" onClick={() => { setForm({ ...form, sections: form.sections.filter((_, index) => index !== sectionIndex) }); setActiveSection(Math.max(0, sectionIndex - 1)); }} disabled={form.sections.length === 1}>Remove</button>
              </div>
            </div>
            <div className="membershipBuilderSectionMeta">
              <label>Section title<input value={section.title} onChange={(event) => updateSection(sectionIndex, { title: event.target.value })} /></label>
              <label>Description<input value={section.description} onChange={(event) => updateSection(sectionIndex, { description: event.target.value })} /></label>
            </div>
            <div className="membershipBuilderFields">
              {section.fields.map((field, fieldIndex) => (
                <div className="membershipBuilderField" key={field.id}>
                  <label><span>Field label{field.required ? <strong className="membershipBuilderRequiredMark" aria-label="mandatory">*</strong> : null}</span><input value={field.label} onChange={(event) => updateField(sectionIndex, fieldIndex, { label: event.target.value })} /></label>
                  <label>Field key<input disabled={field.locked} value={field.id} onChange={(event) => updateField(sectionIndex, fieldIndex, { id: event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })} /></label>
                  <label>Type<select disabled={field.locked} value={field.type} onChange={(event) => { const type = event.target.value as MembershipFormField["type"]; updateField(sectionIndex, fieldIndex, { type, options: hasOptions(type) ? field.options?.length ? field.options : ["Option 1"] : [] }); }}><option value="text">Short text</option><option value="email">E-mail</option><option value="url">Website / link</option><option value="textarea">Long text</option><option value="select">Select list</option><option value="radio">Single choice</option><option value="multiselect">Multiple choice</option><option value="checkbox">Acknowledgement</option></select></label>
                  <label>Placeholder<input value={field.placeholder ?? ""} onChange={(event) => updateField(sectionIndex, fieldIndex, { placeholder: event.target.value })} /></label>
                  <label className="membershipBuilderHelp">Help text<input value={field.helpText ?? ""} onChange={(event) => updateField(sectionIndex, fieldIndex, { helpText: event.target.value })} /></label>
                  {hasOptions(field.type) && <label className="membershipBuilderOptions">Options, one per line<textarea rows={4} value={(field.options ?? []).join("\n")} onChange={(event) => updateField(sectionIndex, fieldIndex, { options: event.target.value.split("\n").map((option) => option.trim()).filter(Boolean) })} /></label>}
                  <label className="membershipBuilderRequired"><input type="checkbox" checked={field.required} onChange={(event) => updateField(sectionIndex, fieldIndex, { required: event.target.checked })} />Required</label>
                  <button type="button" className="membershipRemoveField" disabled={field.locked || section.fields.length === 1} onClick={() => updateSection(sectionIndex, { fields: section.fields.filter((_, index) => index !== fieldIndex) })}>Remove field</button>
                </div>
              ))}
            </div>
            <button type="button" className="membershipAddField" onClick={() => updateSection(sectionIndex, { fields: [...section.fields, newField()] })}>Add field to this section</button>
          </article>
        ))}
      </div>

      <div className="membershipBuilderActions">
        <button type="button" onClick={() => { setForm({ ...form, sections: [...form.sections, { id: `section-${Date.now()}`, title: "New section", description: "", fields: [newField()] }] }); setActiveSection(form.sections.length); }}>Add form tab</button>
        <button type="button" className="membershipSaveForm" disabled={isSaving} onClick={save}>{isSaving ? "Saving…" : "Save Membership Form"}</button>
      </div>
      {message && <div className="adminNotice">{message}</div>}
    </section>
  );
};
