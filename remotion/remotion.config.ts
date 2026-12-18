import path from "node:path";
import { Config } from "@remotion/cli/config";
import { enableTailwind } from "@remotion/tailwind-v4";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer("angle");

// Combine Tailwind v4 and the "@/" path alias used by remocn components.
Config.overrideWebpackConfig((currentConfiguration) => {
  const withTailwind = enableTailwind(currentConfiguration);
  return {
    ...withTailwind,
    resolve: {
      ...withTailwind.resolve,
      alias: {
        ...((withTailwind.resolve as { alias?: object } | undefined)?.alias ??
          {}),
        "@": path.join(process.cwd(), "src"),
      },
    },
  };
});
