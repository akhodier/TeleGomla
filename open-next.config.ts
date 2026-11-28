import { defineCloudflareConfig } from "@opennextjs/cloudflare";

const config = defineCloudflareConfig();

// `npm run build` runs the OpenNext build (so Cloudflare Workers Builds,
// whose build command is `npm run build`, produces .open-next/), and
// OpenNext itself calls plain `next build` here to avoid a loop.
export default { ...config, buildCommand: "npx next build" };
