import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const packagedFiles = JSON.parse(
  readFileSync(path.join(root, "package.json"), "utf8"),
).build.files;

// electron-builder ships only what build.files lists. A missing file works in
// development but crashes the installed app at launch.
describe("packaged files", () => {
  it.each(["main.js", "preload.js", "credentialStore.js"])(
    "includes %s and the local files it loads",
    (file) => {
      const source = readFileSync(path.join(root, file), "utf8");
      const required = [...source.matchAll(/require\(['"]\.\/([^'"]+)['"]\)/g)].map(
        ([, name]) => (path.extname(name) ? name : `${name}.js`),
      );

      expect(packagedFiles).toEqual(expect.arrayContaining([file, ...required]));
    },
  );
});
