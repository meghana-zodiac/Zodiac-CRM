import { defineConfig } from "nitro/config";

export default defineConfig({
  // Leave time for the parser's bounded 120-second request plus authentication.
  vercel: { functions: { maxDuration: 180 } },
});
