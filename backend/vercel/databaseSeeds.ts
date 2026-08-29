import type { Client } from "@libsql/client/web";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { defaultPrograms } from "../../app/data/programContent";
import { defaultPublications } from "../../app/data/publicationContent";
import { defaultInsights } from "../../app/data/insightContent";
import { demoTeam } from "../../app/data/demoTeam";
import { defaultProgramDomainsBySlug, defaultPublicationCategories, defaultPublicationCategoryBySlug } from "../../app/data/contentTaxonomy";
import { permissionCatalogue } from "@gnsrl/access-control";

const seededHash = (password: string) => {
  const salt = randomBytes(16);
  const digest = pbkdf2Sync(password, salt, 600_000, 32, "sha256");
  return `pbkdf2_sha256$600000$${salt.toString("base64url")}$${digest.toString("base64url")}`;
};

export const PACKAGED_PRIMARY_SUPER_ADMIN_EMAIL = "arorasaksham88@gmail.com";
export const PACKAGED_PRIMARY_SUPER_ADMIN_NAME = "Saksham Arora";

// One-way hash of the owner-approved initial credential. A fresh deployment
// permits this protected Primary SA to sign in only so the mandatory password
// change can be completed. Existing Primary-SA credentials are never reset.
const packagedPrimarySuperAdminPasswordHash = "pbkdf2_sha256$600000$7NCF8pP8pWt8-u3zJy_68Q$KNOVslnSoG3YwPioery7wSi9iGOf-QYN9qQJ3jVEzP8";

const seedBootstrapAdmin = async (client: Client) => {
  const primary = (await client.execute("SELECT id, username, secondary_email FROM admin_users WHERE sa_slot = 'primary' LIMIT 1")).rows[0];
  if (primary) return; // Never reset an established Primary identity or password.
  const email = PACKAGED_PRIMARY_SUPER_ADMIN_EMAIL;
  const name = PACKAGED_PRIMARY_SUPER_ADMIN_NAME;
  const existing = (await client.execute({
    sql: "SELECT id, username, secondary_email FROM admin_users WHERE LOWER(username) = LOWER(?) OR LOWER(secondary_email) = LOWER(?)",
    args: [email, email],
  })).rows[0];
  if (!existing) await client.execute({
    sql: `INSERT INTO admin_users(
      username, full_name, display_name, password_hash, is_active, is_super_admin, sa_slot,
      force_password_change, invitation_status, primary_email_verified
    ) VALUES (?, ?, ?, ?, 1, 1, 'primary', 1, 'active', 1)`,
    args: [email, name, name, packagedPrimarySuperAdminPasswordHash],
  });
  const bootstrapUser = existing ?? (await client.execute({
    sql: "SELECT id, username, secondary_email FROM admin_users WHERE LOWER(username) = LOWER(?)",
    args: [email],
  })).rows[0];
  if (!bootstrapUser) throw new Error("The bootstrap Primary Super Admin could not be bound.");
  const currentUsername = String(bootstrapUser.username ?? "").trim().toLowerCase();
  const secondaryEmail = currentUsername && currentUsername !== email ? currentUsername : String(bootstrapUser.secondary_email ?? "");
  await client.execute({
    sql: `UPDATE admin_users SET username = ?, secondary_email = ?, full_name = ?, display_name = ?,
      password_hash = ?, is_active = 1, is_super_admin = 1, sa_slot = 'primary',
      force_password_change = 1, invitation_status = 'active', primary_email_verified = 1 WHERE id = ?`,
    args: [email, secondaryEmail, name, name, packagedPrimarySuperAdminPasswordHash, Number(bootstrapUser.id)],
  });
  await client.execute({
    sql: "INSERT OR IGNORE INTO user_roles(user_id, role_id) SELECT users.id, roles.id FROM admin_users AS users CROSS JOIN roles WHERE users.sa_slot = 'primary' AND roles.name = 'Master Admin' AND roles.is_deleted = 0",
  });
};

export const seedDefaults = async (client: Client) => {
  const allPermissions = permissionCatalogue.filter((permission) => permission.delegable).map((permission) => permission.code);
  const allApprovals = ["membership", "member_profiles", "partnerships", "password_resets", "account_changes", "programs", "publications", "insights"];
  const roles = [
    ["Master Admin", "Complete delegated administration access.", allPermissions, allApprovals],
    ["Admin", "Legacy complete administration access.", allPermissions, allApprovals],
    ["Membership Approver", "Review applications and manage members.", ["membership.application.view", "membership.application.review", "membership.application.decide", "membership.member.edit", "membership.member.change_email", "membership.member.change_status", "membership.profile.manage_visibility", "membership.profile.approve", "membership.renewal.view", "membership.renewal.start", "membership.renewal.record_payment", "membership.renewal.complete", "membership.renewal.correct_payment", "membership.renewal.cancel", "access.password_reset.review"], ["membership", "member_profiles", "password_resets"]],
    ["Content Contributor", "Create, edit and submit Programs, Library and Insights records for approval.", ["content.program.view", "content.program.create_edit", "content.program.submit", "content.library.view", "content.library.create_edit", "content.library.submit", "content.insight.view", "content.insight.create_edit", "content.insight.submit"], []],
    ["Content Publisher", "Approve, publish and arrange Programs, Library and Insights records.", ["content.program.view", "content.program.approve", "content.program.publish", "content.program.manage_placement", "content.program.unpublish", "content.program.delete_restore", "content.library.view", "content.library.approve", "content.library.publish", "content.library.manage_placement", "content.library.unpublish", "content.library.delete_restore", "content.insight.view", "content.insight.approve", "content.insight.publish", "content.insight.manage_placement", "content.insight.manage_sources", "content.insight.unpublish", "content.insight.delete_restore"], ["programs", "publications", "insights"]],
    ["Content Editor", "Legacy contributor role. Create, edit and submit content for approval.", ["content.program.view", "content.program.create_edit", "content.program.submit", "content.library.view", "content.library.create_edit", "content.library.submit", "content.insight.view", "content.insight.create_edit", "content.insight.submit"], []],
  ] as const;
  await client.batch(roles.flatMap(([name, description, permissions, approvalScopes]) => [
    {
      sql: "INSERT OR IGNORE INTO roles(name, description, is_system, permissions_json, approval_scopes_json) VALUES (?, ?, 1, ?, ?)",
      args: [name, description, JSON.stringify(permissions), JSON.stringify(approvalScopes)],
    },
    { sql: "UPDATE roles SET permissions_json = ?, approval_scopes_json = ? WHERE name = ?", args: [JSON.stringify(permissions), JSON.stringify(approvalScopes), name] },
  ]), "write");
  await seedBootstrapAdmin(client);
  await client.batch([
    "INSERT OR IGNORE INTO membership_id_settings(id) VALUES (1)",
    "INSERT OR IGNORE INTO admin_ui_settings(id) VALUES (1)",
    "INSERT OR IGNORE INTO partnership_settings(id, is_visible, partners_json) VALUES (1, 0, '[]')",
  ], "write");
  const defaultMessagePurposes = [
    ["general", "General Enquiry", "Sent after the public contact form is submitted."],
    ["membership_approved", "Membership Approved", "Sent after a membership application is approved."],
    ["membership_rejected", "Membership Rejected", "Sent after a membership application is not approved."],
    ["membership_renewal", "Membership Renewal", "Sent before membership renewal and repeated at the configured interval."],
    ["membership_deactivated", "Membership Deactivated", "Sent when a membership is deactivated."],
    ["membership_renewal_completed", "Renewal Completed", "Sent after a membership renewal and payment record are completed."],
    ["admin_access_invitation", "Admin Access Invitation", "Mandatory password-setup invitation sent when approved Admin access is assigned."],
    ["admin_role_access_confirmation", "Admin Role & Access Confirmation", "Mandatory summary sent after Admin password setup or an access change."],
    ["audit_archive", "Audit Deletion Archive", "Mandatory archive notification queued for every Super Admin before Audit records are deleted."],
    ["admin_password_reset", "Admin Password Reset", "Secure password-reset link sent after an administrator requests recovery."],
    ["admin_password_changed", "Admin Password Changed", "Mandatory security notice sent after an existing administrator password is replaced."],
  ];
  await client.batch(defaultMessagePurposes.flatMap(([slug, label, description]) => [
    {
      sql: "INSERT OR IGNORE INTO email_message_purposes(slug, label, description, is_active, is_system) VALUES (?, ?, ?, 1, 1)",
      args: [slug, label, description],
    },
    {
      sql: "UPDATE email_message_purposes SET label = ?, description = ?, is_active = 1, is_system = 1, is_deleted = 0, updated_at = CURRENT_TIMESTAMP WHERE slug = ?",
      args: [label, description, slug],
    },
  ]), "write");
  const defaultMessages = [
    ["general", "General Enquiry", "We received your GNSRL enquiry", "Dear {full_name},\n\nThank you for contacting GNSRL about {area_of_interest}. Your enquiry has been received and our team will respond using the contact details you provided.\n\nRegistration E-mail: {email}\nEnquiry: {description}\n\nGNSRL Team"],
    ["membership_approved", "Membership Approved", "Welcome to GNSRL · {membership_id}", "Dear {full_name},\n\nYour GNSRL membership has been approved.\n\nMembership ID: {membership_id}\nMembership start date: {membership_start_date}\n\nWelcome to the GNSRL community.\n\nGNSRL Membership Team"],
    ["membership_rejected", "Membership Rejected", "Your GNSRL membership application", "Dear {full_name},\n\nThank you for your interest in GNSRL. After review, we are unable to approve your membership application at this time.\n\nGNSRL Membership Team"],
    ["membership_renewal", "Membership Renewal", "Your GNSRL membership renewal is approaching · {membership_id}", "Dear {full_name},\n\nYour GNSRL membership is due for renewal in {renewal_days_remaining} days.\n\nMembership ID: {membership_id}\nMembership end date: {membership_end_date}\n\nPlease complete your renewal to continue with the GNSRL community.\n\nGNSRL Membership Team"],
    ["membership_deactivated", "Membership Deactivated", "Your GNSRL membership status · {membership_id}", "Dear {full_name},\n\nYour GNSRL membership {membership_id} has been deactivated. Please contact the GNSRL Membership Team if you need clarification or assistance.\n\nGNSRL Membership Team"],
    ["membership_renewal_completed", "Renewal Completed", "Your GNSRL membership renewal is complete · {membership_id}", "Dear {full_name},\n\nYour GNSRL membership renewal is complete.\n\nMembership ID: {membership_id}\nRenewal period: {membership_start_date} to {membership_end_date}\nPayment: {payment_amount} {payment_currency}\nReceipt / reference: {receipt_number}\n\nThank you for continuing with the GNSRL community.\n\nGNSRL Membership Team"],
    ["admin_access_invitation", "Admin Access Invitation", "Set up your GNSRL Admin access", "Dear {full_name},\n\nApproved Admin access has been assigned to your GNSRL member account ({membership_id}).\n\nRoles: {role_names}\nAssigned by: {assigned_by_name}\n\nCreate your password using this secure link: {password_setup_url}\nThe link expires {setup_link_expiry}. Your password must follow: {password_rules}.\n\nLogin E-mail: {registration_email}\nSupport: {support_email}\n\nGNSRL Administration"],
    ["admin_role_access_confirmation", "Admin Role & Access Confirmation", "Your GNSRL Admin access is ready", "Dear {full_name},\n\n{access_intro}\n\nAdmin level: {admin_level}\nRoles: {role_names}\nPermissions: {permission_list}\nApproval access: {approval_scope_list}\nStatus: {access_status}\nEffective: {access_effective_at}\nChange: {access_change_summary}\n\n{login_email_guidance}\nAdmin login: {admin_login_url}\nSupport: {support_email}\n\nGNSRL Administration"],
    ["audit_archive", "Audit Deletion Archive", "Mandatory GNSRL Audit archive · {deleted_at}", "Dear {full_name},\n\n{deleted_by} deleted {record_count} Audit record(s). The protected archive was created before deletion and cannot be overridden.\n\nArchive delivery: {archive_format}\nSecure archive link: {archive_link}\n\nGNSRL Administration"],
    ["admin_password_reset", "Admin Password Reset", "Reset your GNSRL administrator password", "Dear {full_name},\n\nOpen this secure link to choose a new password: {password_reset_url}\n\nThis link expires in {link_expiry} and can be used only once. If you did not request this change, you can safely ignore this E-mail.\n\nGNSRL Administration"],
    ["admin_password_changed", "Admin Password Changed", "Your GNSRL administrator password was changed", "Dear {full_name},\n\nYour GNSRL administrator password was changed at {password_changed_at}.\n\nSession status: {session_status}\nAdmin login: {admin_login_url}\n\nIf you did not make or approve this change, contact {support_email} immediately.\n\nGNSRL Administration"],
  ];
  await client.batch(defaultMessages.flatMap(([messageType, name, subject, content]) => [
    {
      sql: "INSERT INTO email_message_templates(message_type, name, subject, content, sender_email, delay_minutes, is_active) SELECT ?, ?, ?, ?, ?, 0, 1 WHERE EXISTS (SELECT 1 FROM email_message_purposes WHERE slug = ? AND is_deleted = 0) AND NOT EXISTS (SELECT 1 FROM email_message_templates WHERE message_type = ?)",
      args: [messageType, name, subject, content, process.env.RESET_EMAIL_FROM ?? "", messageType, messageType],
    },
    { sql: "UPDATE email_message_templates SET name = ? WHERE message_type = ?", args: [name, messageType] },
  ]), "write");
  const configuredSender = process.env.RESET_EMAIL_FROM?.trim() ?? "";
  if (configuredSender) {
    await client.execute({
      sql: "UPDATE system_email_settings SET sender_email = CASE WHEN sender_email = '' THEN ? ELSE sender_email END WHERE id = 1",
      args: [configuredSender],
    });
  }
  await client.batch(defaultPublicationCategories.map((name) => ({
    sql: "INSERT OR IGNORE INTO publication_categories(name) VALUES (?)",
    args: [name],
  })), "write");
  const legacyCategoryMap: Array<[string, string]> = [
    ["Research Papers", "Research Paper"],
    ["Journal Articles", "Journal Article"],
    ["Evidence Reviews", "Review Article"],
    ["Research Syntheses", "Review Article"],
    ["Research Frameworks", "Technical Note"],
    ["Policy & Governance", "Policy Paper"],
    ["Policy Briefs", "Policy Paper"],
  ];
  for (const [legacyName, revisedName] of legacyCategoryMap) {
    await client.batch([
      {
        sql: `UPDATE content_entries SET publication_category_id = (SELECT id FROM publication_categories WHERE name = ?) WHERE publication_category_id = (SELECT id FROM publication_categories WHERE name = ?)`,
        args: [revisedName, legacyName],
      },
      {
        sql: "DELETE FROM publication_categories WHERE name = ? AND NOT EXISTS (SELECT 1 FROM content_entries WHERE publication_category_id = publication_categories.id)",
        args: [legacyName],
      },
    ], "write");
  }
  const publicationCategoryRows = await client.execute("SELECT id, name FROM publication_categories");
  const publicationCategoryIds = new Map(
    publicationCategoryRows.rows.map((row) => [String(row.name), Number(row.id)]),
  );
  await client.batch(defaultPrograms.flatMap((entry) => {
    const domains = JSON.stringify(defaultProgramDomainsBySlug[entry.slug] ?? []);
    return [
      {
        sql: `INSERT OR IGNORE INTO content_entries(
          kind, slug, header, image_url, description, content, external_url, is_published, domains_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        args: [entry.kind, entry.slug, entry.header, entry.image_url, entry.description, entry.content || `${entry.header} is part of the managed GNSRL program portfolio.`, entry.external_url, domains],
      },
      {
        sql: "UPDATE content_entries SET domains_json = ? WHERE kind = 'program' AND slug = ? AND COALESCE(domains_json, '[]') IN ('', '[]')",
        args: [domains, entry.slug],
      },
    ];
  }), "write");
  await client.batch(defaultPublications.flatMap((entry) => {
    const categoryId = publicationCategoryIds.get(defaultPublicationCategoryBySlug[entry.slug]);
    return [
      {
        sql: `INSERT OR IGNORE INTO content_entries(
          kind, slug, header, image_url, description, content, external_url, is_published, publication_category_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        args: [entry.kind, entry.slug, entry.header, entry.image_url, entry.description, entry.content || `${entry.header} is part of the managed GNSRL publication portfolio.`, entry.external_url, categoryId ?? null],
      },
      ...(categoryId ? [{
        sql: "UPDATE content_entries SET publication_category_id = ? WHERE kind = 'publication' AND slug = ? AND publication_category_id IS NULL",
        args: [categoryId, entry.slug],
      }] : []),
    ];
  }), "write");
  await client.batch(defaultInsights.map((entry) => ({
      sql: `INSERT OR IGNORE INTO content_entries(
        kind, slug, header, image_url, description, content, external_url, is_published,
        content_type, interview_format, author_name, author_role, published_at,
        duration_label, topic, news_origin, source_name, news_source_id, is_featured, display_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        entry.kind,
        entry.slug,
        entry.header,
        entry.image_url,
        entry.description,
        entry.content,
        entry.external_url,
        entry.content_type,
        entry.interview_format,
        entry.author_name,
        entry.author_role,
        entry.published_at,
        entry.duration_label,
        entry.topic,
        entry.news_origin ?? "gnsrl",
        entry.source_name ?? "GNSRL",
        entry.news_source_id ?? null,
        entry.is_featured ? 1 : 0,
        entry.display_order,
      ],
    })), "write");
  await client.batch(demoTeam.map((person) => ({
      sql: `INSERT INTO membership_requests(
        full_name, email, region, current_role, organization, pathway, statement, status, payment_status
      ) SELECT ?, ?, 'International', ?, 'GNSRL', 'Research Contributor', ?, 'approved', 'waived'
      WHERE NOT EXISTS (SELECT 1 FROM membership_requests WHERE email = ?)`,
      args: [person.fullName, person.email, person.role, person.bio, person.email],
    })), "write");
  const requestRows = await client.execute("SELECT id, email FROM membership_requests WHERE email LIKE 'demo.team%@gnsrl.local'");
  const requestIds = new Map(requestRows.rows.map((row) => [String(row.email), Number(row.id)]));
  const demoPasswordHash = seededHash(randomBytes(32).toString("base64url"));
  await client.batch(demoTeam.flatMap((person) => {
    const requestId = requestIds.get(person.email);
    if (!requestId) return [];
    return [
      {
        sql: `INSERT OR IGNORE INTO members(
          request_id, membership_id, full_name, email, start_date, end_date, tenure_months,
          profile_image_url, gnsrl_role, short_bio, show_on_about, show_on_team, display_order, position_code,
          region, current_role, organization, pathway, research_domains_json
        ) VALUES (?, ?, ?, ?, '2026-01-01', '2035-12-31', 120, ?, ?, ?, ?, 1, ?, ?, ?, ?, 'GNSRL', 'Research Contributor', ?)`,
        args: [requestId, `DEMO-GNSRL-${String(person.order).padStart(4, "0")}`, person.fullName, person.email, person.profileImageUrl, person.role, person.bio, person.order <= 8 ? 1 : 0, person.order <= 8 ? person.order : person.order - 8, "", person.region, person.currentRole, JSON.stringify(person.domains)],
      },
      { sql: "UPDATE members SET profile_image_url = CASE WHEN profile_image_url = '' THEN ? ELSE profile_image_url END, gnsrl_role = CASE WHEN gnsrl_role = '' THEN ? ELSE gnsrl_role END, short_bio = CASE WHEN short_bio = '' THEN ? ELSE short_bio END, region = CASE WHEN region = '' THEN ? ELSE region END, current_role = CASE WHEN current_role = '' THEN ? ELSE current_role END, organization = CASE WHEN organization = '' THEN 'GNSRL' ELSE organization END, pathway = CASE WHEN pathway = '' THEN 'Research Contributor' ELSE pathway END, research_domains_json = CASE WHEN research_domains_json IN ('', '[]') THEN ? ELSE research_domains_json END WHERE request_id = ?", args: [person.profileImageUrl, person.role, person.bio, person.region, person.currentRole, JSON.stringify(person.domains), requestId] },
      {
        sql: `INSERT INTO admin_users(username, full_name, display_name, password_hash, is_active, invitation_status)
          SELECT ?, ?, ?, ?, 0, 'revoked'
          WHERE NOT EXISTS (SELECT 1 FROM admin_users WHERE LOWER(username) = LOWER(?))`,
        args: [person.email, person.fullName, person.fullName, demoPasswordHash, person.email],
      },
    ];
  }), "write");
};
