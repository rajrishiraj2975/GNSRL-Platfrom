import type {
  AdminEmailTestResult,
  AdminUiSettings,
  ContactEmailRoute,
  ContactSetting,
  ContentDraft,
  ContentEntry,
  LegalPageSetting,
  SocialLinkSetting,
  EmailTestRecipientSearch,
  EmailTestSender,
  LibraryAuthorMember,
} from "./types";
import { apiRoot } from "../config/api";
import { publishAdminChange } from "../lib/adminChangeSignal";
import type { EmailDeliveryDraft, EmailDeliverySetting } from "./emailDelivery";

const request = async <ResponseType>(
  path: string,
  options: RequestInit = {},
): Promise<ResponseType> => {
  const response = await fetch(`${apiRoot}${path}`, options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(body.detail ?? "Request failed");
  }
  const result = await response.json() as ResponseType;
  const method = (options.method ?? "GET").toUpperCase();
  if (path.startsWith("/admin/") && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    publishAdminChange(path);
  }
  return result;
};

const authenticatedHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
  "X-GNSRL-Timezone": Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
});

export const loginAdmin = (username: string, password: string, terminateExisting = false) =>
  request<{ token: string }>("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, terminate_existing: terminateExisting }),
  });

export const logoutAdmin = (token: string) =>
  request<{ status: string }>("/auth/logout", { method: "POST", headers: authenticatedHeaders(token) });

export const getAdminLoginSettings = () =>
  request<AdminUiSettings>("/auth/settings");

export const requestPasswordReset = (username: string) =>
  request<{ message: string; reset_url?: string }>("/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username }),
  });

export const submitPasswordReset = (resetToken: string, password: string) =>
  request<{ message: string }>("/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: resetToken, password }),
  });

export type AdminSetupDetails = {
  status: "valid";
  full_name: string;
  registration_email: string;
  membership_id: string;
  expires_at: string;
  password_rules: string;
};

export const getAdminSetupDetails = (setupToken: string) =>
  request<AdminSetupDetails>(`/auth/setup-password?token=${encodeURIComponent(setupToken)}`);

export const submitAdminSetupPassword = (
  setupToken: string,
  password: string,
  confirmation: string,
) => request<{ message: string }>("/auth/setup-password", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ token: setupToken, password, confirmation }),
});

export const getAdminResource = <ResponseType>(path: string, token: string) =>
  request<ResponseType>(path, { headers: authenticatedHeaders(token) });

export const searchLibraryAuthorMembers = (query: string, token: string, limit = 20) => {
  const parameters = new URLSearchParams({ q: query, limit: String(limit) });
  return getAdminResource<{ items: LibraryAuthorMember[] }>(`/admin/library-author-members?${parameters.toString()}`, token);
};

export const searchAdminEmailTestRecipients = (query: string, token: string, limit = 20) => {
  const parameters = new URLSearchParams({ q: query, limit: String(limit) });
  return getAdminResource<EmailTestRecipientSearch>(`/admin/email-test-recipients?${parameters.toString()}`, token);
};

export const getAdminEmailTestSender = (token: string) =>
  getAdminResource<EmailTestSender>("/admin/email-test-sender", token);

export const getAdminEmailDeliverySettings = (token: string) =>
  getAdminResource<EmailDeliverySetting>("/admin/email-delivery-settings", token);

export const saveAdminEmailDeliverySettings = (payload: EmailDeliveryDraft, token: string) =>
  request<EmailDeliverySetting>("/admin/email-delivery-settings", {
    method: "PUT",
    headers: authenticatedHeaders(token),
    body: JSON.stringify(payload),
  });

export const verifyAdminEmailDeliverySettings = (token: string) =>
  request<EmailDeliverySetting>("/admin/email-delivery-settings/verify", {
    method: "POST",
    headers: authenticatedHeaders(token),
    body: JSON.stringify({}),
  });

export const updateAdminResource = <PayloadType, ResponseType>(
  path: string,
  token: string,
  payload: PayloadType,
) => request<ResponseType>(path, {
  method: "PUT",
  headers: authenticatedHeaders(token),
  body: JSON.stringify(payload),
});

export const createContent = (draft: ContentDraft, token: string) =>
  request<ContentEntry>("/admin/content", {
    method: "POST",
    headers: authenticatedHeaders(token),
    body: JSON.stringify(draft),
  });

export const updateContent = (id: number, draft: ContentDraft, token: string) =>
  request<ContentEntry>(`/admin/content/${id}`, {
    method: "PUT",
    headers: authenticatedHeaders(token),
    body: JSON.stringify(draft),
  });

export const approveContent = (id: number, token: string) =>
  request<ContentEntry>(`/admin/content/${id}/approve`, {
    method: "POST",
    headers: authenticatedHeaders(token),
    body: JSON.stringify({}),
  });

export const changeContentPlacement = (
  id: number,
  action: "onscreen" | "publish" | "unpublish" | "restore" | "move_earlier" | "move_later",
  token: string,
) => request<ContentEntry>(`/admin/content/${id}/placement`, {
  method: "POST",
  headers: authenticatedHeaders(token),
  body: JSON.stringify({ action }),
});

export const placeContentInShowcase = (
  id: number,
  section: string,
  token: string,
  replaceItemId?: number,
) => request(`/admin/content-placements/${id}`, {
  method: "POST",
  headers: authenticatedHeaders(token),
  body: JSON.stringify({ section, replace_item_id: replaceItemId }),
});

export const removeContentFromShowcase = (id: number, token: string) =>
  request(`/admin/content-placements/${id}`, { method: "DELETE", headers: authenticatedHeaders(token) });

export const moveContentInShowcase = (id: number, direction: "earlier" | "later", token: string) =>
  request(`/admin/content-placements/${id}/${direction}`, {
    method: "POST",
    headers: authenticatedHeaders(token),
  });

export const reorderContentShowcase = (
  kind: "publication" | "insight",
  section: string,
  contentIds: number[],
  token: string,
) => request("/admin/content-placements/reorder", {
  method: "PUT",
  headers: authenticatedHeaders(token),
  body: JSON.stringify({ kind, section, content_ids: contentIds }),
});

export const returnContent = (id: number, comment: string, token: string) =>
  request<ContentEntry>(`/admin/content/${id}/return`, {
    method: "POST",
    headers: authenticatedHeaders(token),
    body: JSON.stringify({ comment }),
  });

export const createAdminResource = <PayloadType, ResponseType>(
  path: string,
  token: string,
  payload?: PayloadType,
) => request<ResponseType>(path, {
  method: "POST",
  headers: authenticatedHeaders(token),
  body: payload ? JSON.stringify(payload) : undefined,
});

export const deleteAdminResource = <ResponseType>(path: string, token: string) =>
  request<ResponseType>(path, {
    method: "DELETE",
    headers: authenticatedHeaders(token),
  });

const sendAdminEmailTest = (
  path: string,
  token: string,
  memberId: number,
  requestId: string,
) => request<AdminEmailTestResult>(path, {
  method: "POST",
  headers: authenticatedHeaders(token),
  body: JSON.stringify({ member_id: memberId, request_id: requestId }),
});

export const sendAdminEmailTemplateTest = (
  templateId: number,
  memberId: number,
  requestId: string,
  token: string,
) => sendAdminEmailTest(`/admin/email-messages/${templateId}/test`, token, memberId, requestId);

export const sendAdminSystemSenderTest = (
  memberId: number,
  requestId: string,
  token: string,
) => sendAdminEmailTest("/admin/email-settings/test", token, memberId, requestId);

export const sendAdminContactRouteTest = (
  route: ContactEmailRoute,
  memberId: number,
  requestId: string,
  token: string,
) => request<AdminEmailTestResult>("/admin/contact/test-email", {
  method: "POST",
  headers: authenticatedHeaders(token),
  body: JSON.stringify({ route, member_id: memberId, request_id: requestId }),
});

export const uploadAdminImage = async (image: File, token: string) => {
  const formData = new FormData();
  formData.append("image", image);
  return request<{ url: string }>("/admin/uploads", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
};

export type ManagedDocumentUpload = {
  kind: "program" | "publication" | "insight";
  url: string;
  file_name: string;
  size: number;
  title: string;
  summary_html?: string;
  authors?: string;
  abstract_html?: string;
  keywords?: string[];
  content_html: string;
  references_html?: string;
  image_count: number;
  table_count: number;
  link_count?: number;
  conversion_messages: string[];
};

export const uploadAdminDocument = async (
  document: File,
  kind: ManagedDocumentUpload["kind"],
  token: string,
  mode: "standard" | "qa" = "standard",
) => {
  const formData = new FormData();
  formData.append("document", document);
  formData.append("kind", kind);
  formData.append("mode", mode);
  return request<ManagedDocumentUpload>("/admin/document-uploads", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
};

export type AdminResources = ContactSetting | LegalPageSetting[] | SocialLinkSetting[];
