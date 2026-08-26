"use client";

import { FormEvent, useState } from "react";
import { Trash2 } from "lucide-react";
import { createAdminResource, deleteAdminResource } from "../api";
import type { PublicationCategory } from "../types";

type PublicationCategoriesPanelProps = {
  categories: PublicationCategory[];
  onReload: () => Promise<void>;
  token: string;
};

export const PublicationCategoriesPanel = ({ categories, onReload, token }: PublicationCategoriesPanelProps) => {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const addCategory = async (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    try {
      setSaving(true);
      await createAdminResource<{ name: string }, PublicationCategory>(
        "/admin/publication-categories",
        token,
        { name: name.trim() },
      );
      setName("");
      setMessage("Library category added.");
      await onReload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Category could not be added");
    } finally {
      setSaving(false);
    }
  };

  const removeCategory = async (category: PublicationCategory) => {
    if (category.document_count > 0) {
      setMessage(`This category contains ${category.document_count} publication${category.document_count === 1 ? "" : "s"}. Move or remove them before deleting the category.`);
      return;
    }
    if (!window.confirm("This category contains zero documents. Continue with deletion?")) return;
    setMessage("");
    try {
      await deleteAdminResource<{ status: string }>(
        `/admin/publication-categories/${category.id}?confirm=true`,
        token,
      );
      setMessage("Publication category deleted.");
      await onReload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Category could not be deleted");
    }
  };

  return (
    <div className="publicationCategoryWorkspace">
      <form className="publicationCategoryCreator" onSubmit={addCategory}>
        <div>
          <h2>Add Library Category</h2>
          <p>Create the controlled scholarly record types used across the Research Library.</p>
        </div>
        <label>
          Category Name
          <input
            maxLength={100}
            minLength={2}
            onChange={(event) => setName(event.target.value)}
            placeholder="For example: Research Paper"
            required
            value={name}
          />
        </label>
        <button disabled={saving || name.trim().length < 2} type="submit">
          {saving ? "Adding…" : "Add Category"}
        </button>
      </form>

      <div className="publicationCategoryList">
        <div className="publicationCategoryListHeading">
          <div><h2>Revised Category List</h2><p>Categories containing scholarly records cannot be deleted.</p></div>
          <strong>{categories.length} Categories</strong>
        </div>
        <div className="adminDataTable publicationCategoryTable">
          <div className="adminDataHeader"><span>Category Name</span><span>Created Date</span><span>Documents</span><span>Action</span></div>
          {categories.map((category) => (
            <article key={category.id}>
              <strong>{category.name}</strong>
              <span>{category.created_at ? new Date(category.created_at).toLocaleDateString() : "—"}</span>
              <span>{category.document_count}</span>
              <button
                aria-label={`Delete ${category.name}`}
                className="adminIconButton adminCategoryDelete"
                disabled={category.document_count > 0}
                onClick={() => void removeCategory(category)}
                title={category.document_count > 0 ? "Move or remove all publications before deleting this category" : "Delete category"}
                type="button"
              >
                <Trash2 />
              </button>
            </article>
          ))}
          {!categories.length ? <p className="adminEmpty">No publication categories have been created.</p> : null}
        </div>
      </div>
      {message ? <small className="adminNotice">{message}</small> : null}
    </div>
  );
};
