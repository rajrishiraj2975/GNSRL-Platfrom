"use client";

import { FormEvent, useEffect, useState } from "react";
import { createAdminResource, getAdminResource } from "../api";
import type { AdminUserSetting } from "../types";
import { AdminRequiredLabel } from "./AdminRequiredMark";

type AddUserPanelProps = { token: string };

export const AddUserPanel = ({ token }: AddUserPanelProps) => {
  const [users, setUsers] = useState<AdminUserSetting[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    getAdminResource<AdminUserSetting[]>("/admin/users", token).then(setUsers).catch((error) => setMessage(error.message));
  }, [token]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    try {
      const user = await createAdminResource<object, AdminUserSetting>("/admin/users", token, {
        full_name: values.get("full_name"),
        username: values.get("username"),
        password: values.get("password"),
      });
      setUsers((current) => [...current, user]);
      setMessage("User added. Assign one or more roles next.");
      form.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to add user");
    }
  };

  return (
    <section className="adminPanel">
      <div className="adminPanelHeading"><div><span>ACCESS</span><h1>Add User</h1></div><p>Create additional users who can sign in to the admin panel.</p></div>
      <div className="adminTwoColumn">
        <form className="adminSettingsForm" onSubmit={handleSubmit}>
          <label><AdminRequiredLabel>Full name</AdminRequiredLabel><input name="full_name" minLength={2} required /></label>
          <label><AdminRequiredLabel>Login E-mail</AdminRequiredLabel><input name="username" type="email" required /></label>
          <label><AdminRequiredLabel>Temporary password</AdminRequiredLabel><input name="password" type="password" minLength={8} required /></label>
          <button type="submit">Add User</button>
          {message && <small className="adminNotice">{message}</small>}
        </form>
        <div className="adminList"><h2>Users</h2>{users.map((user) => <article key={user.id}><strong>{user.preferred_name}</strong><small>{user.username} · {user.roles.map((role) => role.name).join(", ") || "No roles assigned"}</small></article>)}</div>
      </div>
    </section>
  );
};
