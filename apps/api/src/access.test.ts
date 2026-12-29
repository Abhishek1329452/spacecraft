import { describe, expect, it } from "vitest";
import { hasProjectRole } from "@spacecraft/shared";

describe("project access policy", () => {
  it("allows editors to edit but keeps viewers read-only", () => {
    expect(hasProjectRole("EDITOR", ["OWNER", "EDITOR"])).toBe(true);
    expect(hasProjectRole("VIEWER", ["OWNER", "EDITOR"])).toBe(false);
    expect(hasProjectRole("OWNER", ["OWNER"])).toBe(true);
  });
});
