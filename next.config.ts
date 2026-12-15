import { networkInterfaces } from "node:os"

import type { NextConfig } from "next"

/**
 * `next dev` only serves its dev scripts to pages opened at localhost. If you
 * open the app at this computer's LAN address (e.g. http://192.168.1.200:3000)
 * the page renders but never becomes interactive. So allow this machine's own
 * IP addresses, plus anything listed in NEXT_DEV_ORIGINS (comma-separated
 * hostnames, no scheme or port). Production builds ignore this.
 */
function localAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && !i.internal)
    .map((i) => (i!.family === "IPv6" ? `[${i!.address}]` : i!.address))
}

const extraOrigins = (process.env.NEXT_DEV_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", ...localAddresses(), ...extraOrigins],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
}

export default nextConfig
