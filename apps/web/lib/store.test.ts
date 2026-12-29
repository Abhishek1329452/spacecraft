import { afterEach, describe, expect, it } from "vitest";
import { defaultScene, sceneSchema } from "@spacecraft/shared";
import { useEditor } from "./store";

afterEach(() => useEditor.getState().hydrate(structuredClone(defaultScene)));

describe("editor scene history", () => {
  it("adds furniture and undoes/redoes the scene change", () => {
    const before = useEditor.getState().scene.furniture.length;
    useEditor.getState().addFurniture({
      assetId: "test-chair",
      name: "Test chair",
      category: "chairs",
      dimensions: [0.6, 0.8, 0.6],
      price: 250,
      color: "#75805a",
      material: "linen"
    });
    expect(useEditor.getState().scene.furniture).toHaveLength(before + 1);
    useEditor.getState().undo();
    expect(useEditor.getState().scene.furniture).toHaveLength(before);
    useEditor.getState().redo();
    expect(useEditor.getState().scene.furniture).toHaveLength(before + 1);
  });

  it("keeps updated furniture inside the room bounds", () => {
    const item = useEditor.getState().scene.furniture[0];
    useEditor.getState().updateFurniture(item.id, { position: [100, 0, 100] });
    const moved = useEditor.getState().scene.furniture[0];
    expect(moved.position[0]).toBeLessThanOrEqual(defaultScene.room.width / 2 - moved.dimensions[0] / 2);
    expect(moved.position[2]).toBeLessThanOrEqual(defaultScene.room.length / 2 - moved.dimensions[2] / 2);
  });

  it("adds editable wall openings, enforces wall bounds, and includes them in undo history", () => {
    const editor = useEditor.getState();
    expect(editor.addOpening("door")).toBe(true);
    const door = useEditor.getState().scene.openings[0];
    expect(door.type).toBe("door");
    expect(useEditor.getState().selectedOpeningId).toBe(door.id);
    expect(useEditor.getState().updateOpening(door.id, { offset: 20 })).toBe(false);
    expect(useEditor.getState().scene.openings[0].offset).toBe(0);
    useEditor.getState().undo();
    expect(useEditor.getState().scene.openings).toHaveLength(0);
    expect(useEditor.getState().selectedOpeningId).toBeNull();
    useEditor.getState().redo();
    expect(useEditor.getState().scene.openings).toHaveLength(1);
  });

  it("keeps existing openings inside the room when room dimensions are reduced", () => {
    const editor = useEditor.getState();
    expect(editor.addOpening("window")).toBe(true);
    useEditor.getState().updateRoom({ width: 2, height: 2 });
    const scene = useEditor.getState().scene;
    expect(scene.room.height).toBeGreaterThanOrEqual(scene.openings[0].sillHeight + scene.openings[0].height);
    expect(sceneSchema.safeParse(scene).success).toBe(true);
  });
});
