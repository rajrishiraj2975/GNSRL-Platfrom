// The Vercel deployment serves the website and API from the same origin.
// Keeping this relative prevents placeholder or stale environment URLs from
// sending browser requests to a different host and failing CORS/network checks.
export const apiRoot = "/api";
