import esbuild from "esbuild";
import { mkdir } from "fs/promises";
import { argv } from "process";

const watch = argv.includes("--watch");

await mkdir("dist", { recursive: true });

const ctx = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*", "child_process", "util"],
  format: "cjs",
  target: "es2018",
  logLevel: "info",
  sourcemap: "inline",
  treeShaking: true,
  outfile: "dist/main.js",
});

if (watch) {
  await ctx.watch();
  console.log("Watching for changes...");
} else {
  await ctx.rebuild();
  await ctx.dispose();

  // Copy manifest alongside main.js
  const { copyFile } = await import("fs/promises");
  await copyFile("manifest.json", "dist/manifest.json");
}
