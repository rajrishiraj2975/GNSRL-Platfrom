const baseUrl = process.env.SITE_URL ?? "http://localhost:3003";
const routes = [
  "/",
  "/about",
  "/admin",
  "/contact",
  "/councils",
  "/councils/neuro-rights",
  "/domains",
  "/domains/neuro-rights",
  "/domains/ai-biosensing",
  "/domains/digital-psychology",
  "/domains/robotics-neuro-embodied-systems",
  "/domains/neurodata",
  "/domains/multiomics-cognitive-health",
  "/insights",
  "/interviews",
  "/join",
  "/legal/accessibility",
  "/legal/privacy",
  "/legal/terms",
  "/membership",
  "/partnerships",
  "/programs",
  "/publications",
  "/research",
];

const failures = [];
for (const route of routes) {
  try {
    const response = await fetch(`${baseUrl}${route}`, { redirect: "follow" });
    if (!response.ok) failures.push(`${route}: HTTP ${response.status}`);
  } catch (error) {
    failures.push(`${route}: ${error instanceof Error ? error.message : "request failed"}`);
  }
}

if (failures.length) {
  console.error(`Route check failed for ${baseUrl}:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log(`Route check passed: ${routes.length} public and admin routes responded successfully.`);
