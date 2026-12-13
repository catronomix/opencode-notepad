import { defineConfig } from "tsup"
import { solidPlugin } from "esbuild-plugin-solid"

/**
 * Builds the two parts into `dist/`: the server entry (`.`) and the TUI entry
 * (`./tui`).
 *
 * `src/tui.tsx` is compiled with the same Solid transform the host applies when
 * it loads a `.tsx` plugin (`@opentui/solid/bun-plugin`): `babel-preset-solid`
 * with `generate: "universal"` and `moduleName: "@opentui/solid"`. Building it
 * here therefore ships exactly the JS the host used to produce at load time.
 *
 * Everything the host supplies (`@opencode/plugin`, `@opentui/*`, `solid-js`)
 * stays external so a consumer resolves the host's copy, never a second one.
 */
export default defineConfig({
  entry: { index: "src/index.ts", tui: "src/tui.tsx" },
  format: ["esm"],
  dts: true,
  clean: true,
  splitting: false,
  target: "esnext",
  platform: "neutral",
  external: [
    "@opencode/plugin",
    "@opencode/plugin/*",
    "@opentui/core",
    "@opentui/solid",
    "solid-js",
    "solid-js/*",
  ],
  esbuildPlugins: [solidPlugin({ solid: { generate: "universal", moduleName: "@opentui/solid" } })],
})
