import { describe, expect, it } from "vitest";
import { calculateBudget, defaultScene, hasProjectRole, sceneSchema, snapToGrid } from "./index.js";

describe("scene contracts and editor math", () => {
  it("accepts the furnished starting scene", () => {
    expect(sceneSchema.parse(defaultScene)).toEqual(defaultScene);
  });

  it("fills openings when loading older scenes and rejects openings outside the walls", () => {
    const { openings: _openings, ...oldScene } = defaultScene;
    expect(sceneSchema.parse(oldScene).openings).toEqual([]);
    expect(sceneSchema.safeParse({
      ...defaultScene,
      openings: [{ id: "wide-window", type: "window", wall: "back", offset: 3, width: 2, height: 1.2, sillHeight: 0.8 }]
    }).success).toBe(false);
  });

  it("rejects overlapping openings on the same wall", () => {
    const opening = { id: "window-1", type: "window" as const, wall: "back" as const, offset: 0, width: 1.5, height: 1.2, sillHeight: 0.8 };
    expect(sceneSchema.safeParse({ ...defaultScene, openings: [opening, { ...opening, id: "window-2", offset: 0.5 }] }).success).toBe(false);
  });

  it("rejects invalid grid sizes rather than silently changing the value", () => {
    expect(() => snapToGrid(1.2, 0)).toThrow(RangeError);
  });

  it("groups budget totals by furniture category", () => {
    const result = calculateBudget(defaultScene.furniture);
    expect(result.total).toBe(2330);
    expect(result.categories.find((entry) => entry.category === "sofas")?.quantity).toBe(1);
  });

  it("keeps viewer permissions separate from edit permissions", () => {
    expect(hasProjectRole("VIEWER", ["OWNER", "EDITOR"])).toBe(false);
    expect(hasProjectRole("VIEWER", ["OWNER", "EDITOR", "VIEWER"])).toBe(true);
    expect(hasProjectRole(null, ["OWNER"])).toBe(false);
  });
});
