import vinext from "vinext";
import { defineConfig } from "vite";

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

export default defineConfig(async () => {
  const isVercelBuild = process.env.VERCEL === "1" || process.env.NITRO_PRESET === "vercel";

  if (isVercelBuild) {
    const { nitro } = await import("nitro/vite");
    return {
      ssr: {
        external: ["mammoth", "jszip"],
      },
      plugins: [
        vinext(),
        nitro({
          vercel: { functions: { runtime: "nodejs22.x" } },
        }),
      ],
    };
  }

  return {
    server: {
      host: "127.0.0.1",
      ...(isCodexSeatbeltSandbox
        ? { watch: { useFsEvents: false, usePolling: true } }
        : {}),
    },
    ssr: {
      external: ["@libsql/client", "@vercel/blob", "mammoth", "jszip", "ws"],
    },
    plugins: [vinext()],
  };
});
