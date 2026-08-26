import { apiRoot } from "../config/api";
import type { PublicSettings } from "../types/managedContent";

let publicSettingsRequest: Promise<PublicSettings> | undefined;

export const getPublicSettings = () => {
  if (!publicSettingsRequest) {
    publicSettingsRequest = fetch(`${apiRoot}/public/settings`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
      .then((response) => {
        if (!response.ok) throw new Error("Public settings are unavailable");
        return response.json() as Promise<PublicSettings>;
      })
      .catch((error) => {
        publicSettingsRequest = undefined;
        throw error;
      })
      .finally(() => {
        publicSettingsRequest = undefined;
      });
  }
  return publicSettingsRequest;
};
