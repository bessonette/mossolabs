import { fileURLToPath } from "node:url";
import path, { dirname } from "node:path";
import type { StorybookConfig } from "@storybook/react-vite";

const __dirname = dirname(fileURLToPath(import.meta.url));

const config: StorybookConfig = {
  stories: ["../src/**/*.mdx", "../src/**/*.stories.@(ts|tsx)"],
  addons: [
    "@storybook/addon-links",
    "@storybook/addon-docs",
    "@storybook/addon-a11y",
  ],
  framework: { name: "@storybook/react-vite", options: {} },
  // Same alias as vite.config.ts so `@/...` imports resolve in stories. `allowedHosts`: Storybook is
  // also served through Captain Zevo at https://storybook.mossolabs.localhost; ".localhost" allows that
  // name (and any other *.localhost) through Vite's host check.
  viteFinal: async (config) => ({
    ...config,
    resolve: {
      ...config.resolve,
      alias: { ...(config.resolve?.alias ?? {}), "@": path.resolve(__dirname, "../src") },
    },
    server: {
      ...config.server,
      allowedHosts: [".localhost", "storybook.mossolabs.localhost"],
    },
  }),
};
export default config;
