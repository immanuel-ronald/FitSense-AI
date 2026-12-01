import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("universal-site permission strategy", () => {
  it("does not inject on every website at install time", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(process.cwd(), "public", "manifest.json"), "utf8"),
    ) as {
      permissions: string[];
      optional_host_permissions: string[];
      content_scripts: unknown[];
    };

    expect(manifest.permissions).toEqual(expect.arrayContaining(["activeTab", "scripting"]));
    expect(manifest.optional_host_permissions).toEqual(
      expect.arrayContaining(["http://*/*", "https://*/*"]),
    );
    expect(manifest.content_scripts).toEqual([]);
  });
});
