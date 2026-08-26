import { createClient, type Client } from "@libsql/client";
import { ApiError } from "./http";

let database: Client | undefined;

const getDatabaseConfiguration = () => {
  const localUrl = process.env.GNSRL_LOCAL_DATABASE_URL?.trim();
  if (localUrl) return { url: localUrl, authToken: undefined };

  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  return { url, authToken };
};

export const isDatabaseConfigured = () => {
  const { url, authToken } = getDatabaseConfiguration();
  return Boolean(url && (url.startsWith("file:") || authToken));
};

export const getDatabaseClient = () => {
  if (database) return database;

  const { url, authToken } = getDatabaseConfiguration();
  if (!url || (!url.startsWith("file:") && !authToken)) {
    throw new ApiError(503, "The GNSRL database is not connected.");
  }

  database = createClient({ url, authToken });
  return database;
};

export const verifyDatabaseConnection = async () => {
  await getDatabaseClient().execute("SELECT 1");
};
