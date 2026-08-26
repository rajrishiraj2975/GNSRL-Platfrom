export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const json = (body: unknown, status = 200) => Response.json(body, { status });

export const readJson = async <Body extends Record<string, unknown>>(request: Request): Promise<Body> => {
  try {
    return await request.json() as Body;
  } catch {
    throw new ApiError(400, "A valid JSON request body is required");
  }
};

export const requiredString = (
  value: unknown,
  label: string,
  minimum = 1,
  maximum = 5000,
) => {
  if (typeof value !== "string" || value.trim().length < minimum || value.length > maximum) {
    throw new ApiError(422, `${label} is invalid`);
  }
  return value.trim();
};

export const optionalString = (value: unknown, maximum = 5000) => {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" || value.length > maximum) {
    throw new ApiError(422, "A text value is invalid");
  }
  return value.trim();
};

export const booleanValue = (value: unknown, fallback = false) => (
  typeof value === "boolean" ? value : fallback
);

export const integerValue = (
  value: unknown,
  label: string,
  minimum: number,
  maximum: number,
  fallback?: number,
) => {
  const candidate = value === undefined && fallback !== undefined ? fallback : value;
  if (!Number.isInteger(candidate) || Number(candidate) < minimum || Number(candidate) > maximum) {
    throw new ApiError(422, `${label} is invalid`);
  }
  return Number(candidate);
};

export const emailValue = (value: unknown) => {
  const email = requiredString(value, "Email", 3, 180).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(422, "Email is invalid");
  }
  return email;
};

export const handleApiError = (error: unknown) => {
  if (error instanceof ApiError) return json({ detail: error.message }, error.status);
  const message = error instanceof Error ? error.message : "Unexpected API error";
  console.error("GNSRL API error", error);
  return json({ detail: process.env.NODE_ENV === "production" ? "Unexpected API error" : message }, 500);
};
