import { type Client, type InArgs, type Row } from "@libsql/client/web";
import { defaultContactInterestOptions } from "../../app/data/contact";
import { defaultMembershipForm } from "../../app/data/membershipForm";
import { getDatabaseClient } from "./databaseClient";
import { getActiveDatabaseTransaction } from "./databaseTransactionScope";

let siteInitialized: Promise<void> | undefined;

const siteSchema = [
  `CREATE TABLE IF NOT EXISTS contact_settings (
    id INTEGER PRIMARY KEY,
    address TEXT NOT NULL DEFAULT '',
    mobile TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    partnership_email TEXT NOT NULL DEFAULT '',
    membership_email TEXT NOT NULL DEFAULT '',
    response_note TEXT NOT NULL DEFAULT '',
    interest_options_json TEXT NOT NULL DEFAULT '[]',
    show_address INTEGER NOT NULL DEFAULT 0,
    show_mobile INTEGER NOT NULL DEFAULT 0,
    show_email INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS social_links (
    platform TEXT PRIMARY KEY,
    url TEXT NOT NULL DEFAULT '',
    is_visible INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS legal_pages (
    slug TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    is_visible INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS legal_page_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    is_visible INTEGER NOT NULL DEFAULT 1,
    changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    changed_by INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS membership_form_settings (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    introduction TEXT NOT NULL DEFAULT '',
    confirmation TEXT NOT NULL DEFAULT '',
    submit_label TEXT NOT NULL DEFAULT 'Submit Membership Application',
    is_open INTEGER NOT NULL DEFAULT 1,
    sections_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_legal_history_slug ON legal_page_history(slug, changed_at)",
];

const legalPages = [
  ["privacy", "Privacy Policy", "GNSRL collects only the information needed to respond to enquiries, review applications and operate research participation services. Information is used for the purpose for which it was provided, kept only as long as reasonably necessary and shared only when required for service delivery, safety or law. Contact GNSRL to request access, correction or deletion of personal information, subject to applicable obligations."],
  ["terms", "Terms of Use", "This website provides general information about GNSRL research, programs, publications and participation opportunities. Content is provided for education and information and is not medical, legal or professional advice. Users should respect intellectual property, cite published work appropriately and avoid misuse of website services or materials."],
  ["accessibility", "Accessibility", "GNSRL aims to make its digital information understandable, navigable and usable across devices and assistive technologies. We continue to improve semantic structure, keyboard access, contrast, text alternatives and motion preferences. Please contact GNSRL if you encounter an access barrier."],
];

export const getSiteDatabase = () => {
  return getDatabaseClient();
};

const seedSiteDefaults = async (client: Client) => {
  await client.execute({
    sql: "INSERT OR IGNORE INTO contact_settings(id, response_note, interest_options_json) VALUES (1, ?, ?)",
    args: ["We usually respond within 3 to 5 working days.", JSON.stringify(defaultContactInterestOptions)],
  });
  await client.execute({
    sql: `UPDATE contact_settings SET interest_options_json = ?,
      response_note = CASE WHEN response_note = '' THEN ? ELSE response_note END
      WHERE id = 1 AND (interest_options_json = '' OR interest_options_json = '[]')`,
    args: [JSON.stringify(defaultContactInterestOptions), "We usually respond within 3 to 5 working days."],
  });
  await client.execute({
    sql: `INSERT OR IGNORE INTO membership_form_settings(
      id, title, introduction, confirmation, submit_label, is_open, sections_json
    ) VALUES (1, ?, ?, ?, ?, ?, ?)`,
    args: [
      defaultMembershipForm.title,
      defaultMembershipForm.introduction,
      defaultMembershipForm.confirmation,
      defaultMembershipForm.submitLabel,
      defaultMembershipForm.isOpen ? 1 : 0,
      JSON.stringify(defaultMembershipForm.sections),
    ],
  });
  for (const [slug, title, content] of legalPages) {
    await client.execute({
      sql: "INSERT OR IGNORE INTO legal_pages(slug, title, content, is_visible) VALUES (?, ?, ?, 1)",
      args: [slug, title, content],
    });
  }
  for (const platform of ["linkedin", "x", "youtube", "instagram"]) {
    await client.execute({
      sql: "INSERT OR IGNORE INTO social_links(platform, is_visible) VALUES (?, 1)",
      args: [platform],
    });
  }
};

export const prepareSiteDatabase = async () => {
  if (!siteInitialized) {
    siteInitialized = (async () => {
      const client = getSiteDatabase();
      await client.batch(siteSchema, "write");
      await seedSiteDefaults(client);
    })().catch((error) => {
      siteInitialized = undefined;
      throw error;
    });
  }
  return siteInitialized;
};

export const siteExecute = async (sql: string, args: InArgs = []) => {
  await prepareSiteDatabase();
  return (getActiveDatabaseTransaction() ?? getSiteDatabase()).execute({ sql, args });
};

export const siteRows = async (sql: string, args: InArgs = []) => (await siteExecute(sql, args)).rows;
export const siteFirstRow = async (sql: string, args: InArgs = []) => (await siteRows(sql, args))[0];
export const siteStringValue = (value: Row[string]) => String(value ?? "");
