import fs from "fs";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, screen } from "@testing-library/react";

const root = process.cwd();

describe("packaged app", () => {
  it("includes the database schema that main.js reads at launch", () => {
    const { build } = JSON.parse(
      fs.readFileSync(path.join(root, "package.json"), "utf8"),
    );

    expect(fs.existsSync(path.join(root, "schema.sql"))).toBe(true);
    expect(build.files).toContain("schema.sql");
  });

  describe("loaded from a file:// URL", () => {
    const originalUrl = window.location.href;

    beforeEach(() => {
      window.happyDOM.setURL("file:///opt/app/resources/app.asar/dist/index.html");
      document.body.innerHTML = '<div id="root"></div>';
    });

    afterEach(() => {
      document.body.innerHTML = "";
      window.happyDOM.setURL(originalUrl);
    });

    it("shows the Messaging screen first", async () => {
      await act(async () => {
        await import("../../main.jsx");
      });

      expect(
        await screen.findByText(/Matrix is not connected/i, {}, { timeout: 5000 }),
      ).toBeTruthy();
    });
  });
});
