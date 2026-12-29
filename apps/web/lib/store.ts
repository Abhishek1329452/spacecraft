"use client";

import { create } from "zustand";
import { defaultScene, sceneSchema, snapToGrid, type FurnitureInstance, type RoomOpening, type Scene } from "@spacecraft/shared";

type Tool = "select" | "translate" | "rotate" | "scale";
type EditorState = {
  scene: Scene;
  selectedId: string | null;
  selectedIds: string[];
  collidingIds: string[];
  selectedOpeningId: string | null;
  tool: Tool;
  gridVisible: boolean;
  snapping: boolean;
  floorPlan: boolean;
  past: Scene[];
  future: Scene[];
  hydrate: (scene: Scene) => void;
  select: (id: string | null) => void;
  toggleSelected: (id: string) => void;
  clearSelection: () => void;
  selectOpening: (id: string | null) => void;
  setTool: (tool: Tool) => void;
  toggleGrid: () => void;
  toggleSnapping: () => void;
  toggleFloorPlan: () => void;
  addFurniture: (item: Omit<FurnitureInstance, "id" | "position" | "rotation" | "scale">) => void;
  addOpening: (type: RoomOpening["type"]) => boolean;
  updateOpening: (id: string, patch: Partial<RoomOpening>) => boolean;
  removeOpening: (id: string) => void;
  updateFurniture: (id: string, patch: Partial<FurnitureInstance>) => void;
  updateRoom: (patch: Partial<Scene["room"]>) => void;
  removeFurniture: (id: string) => void;
  duplicateFurniture: (id: string) => void;
  undo: () => void;
  redo: () => void;
};

const copy = (scene: Scene) => structuredClone(scene);
function commit(state: EditorState, scene: Scene): Partial<EditorState> {
  return { scene, past: [...state.past.slice(-39), copy(state.scene)], future: [] };
}

export const useEditor = create<EditorState>((set, get) => ({
  scene: defaultScene,
  selectedId: null,
  selectedIds: [],
  collidingIds: [],
  selectedOpeningId: null,
  tool: "select",
  gridVisible: true,
  snapping: true,
  floorPlan: false,
  past: [],
  future: [],
  hydrate: (scene) => set({ scene: sceneSchema.parse(scene), selectedId: null, selectedIds: [], selectedOpeningId: null, collidingIds: [], past: [], future: [] }),
  select: (selectedId) => set({ selectedId, selectedIds: selectedId ? [selectedId] : [], selectedOpeningId: null }),
  toggleSelected: (id) => set((state) => {
    const selectedIds = state.selectedIds.includes(id)
      ? state.selectedIds.filter((selectedId) => selectedId !== id)
      : [...state.selectedIds, id];
    return { selectedIds, selectedId: selectedIds.at(-1) ?? null, selectedOpeningId: null };
  }),
  clearSelection: () => set({ selectedId: null, selectedIds: [], selectedOpeningId: null }),
  selectOpening: (selectedOpeningId) => set({ selectedOpeningId, selectedId: null }),
  setTool: (tool) => set({ tool }),
  toggleGrid: () => set((state) => ({ gridVisible: !state.gridVisible })),
  toggleSnapping: () => set((state) => ({ snapping: !state.snapping })),
  toggleFloorPlan: () => set((state) => ({ floorPlan: !state.floorPlan })),
  addFurniture: (item) => set((state) => {
    const id = `${item.assetId}-${crypto.randomUUID().slice(0, 8)}`;
    const furniture = { ...item, id, position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] };
    const scene = copy(state.scene);
    scene.furniture.push(furniture);
    return { ...commit(state, scene), selectedId: id, selectedOpeningId: null };
  }),
  addOpening: (type) => {
    const state = get();
    const wall = "back";
    const width = type === "door" ? 0.9 : 1.5;
    const height = type === "door" ? Math.min(2.1, state.scene.room.height) : 1.2;
    const sillHeight = type === "door" ? 0 : 0.85;
    const wallLength = state.scene.room.width;
    const candidates = [0, ...Array.from({ length: 60 }, (_, index) => ((index + 1) * 0.25) * (index % 2 === 0 ? 1 : -1))];
    for (const offset of candidates) {
      const opening: RoomOpening = { id: `opening-${crypto.randomUUID().slice(0, 8)}`, type, wall, offset, width, height, sillHeight };
      const candidate = { ...copy(state.scene), openings: [...state.scene.openings, opening] };
      if (Math.abs(offset) + width / 2 <= wallLength / 2 && sceneSchema.safeParse(candidate).success) {
        set({ ...commit(state, candidate), selectedId: null, selectedOpeningId: opening.id });
        return true;
      }
    }
    return false;
  },
  updateOpening: (id, patch) => {
    const state = get();
    const scene = copy(state.scene);
    const opening = scene.openings.find((entry) => entry.id === id);
    if (!opening) return false;
    Object.assign(opening, patch);
    if (!sceneSchema.safeParse(scene).success) return false;
    set(commit(state, scene));
    return true;
  },
  removeOpening: (id) => set((state) => {
    const scene = copy(state.scene);
    scene.openings = scene.openings.filter((opening) => opening.id !== id);
    return { ...commit(state, scene), selectedOpeningId: state.selectedOpeningId === id ? null : state.selectedOpeningId };
  }),
  updateFurniture: (id, patch) => set((state) => {
    const scene = copy(state.scene);
    const item = scene.furniture.find((entry) => entry.id === id);
    if (!item) return state;
    if (patch.position && state.snapping) {
      const step = 0.25;
      patch.position = patch.position.map((value) => snapToGrid(value, step)) as [number, number, number];
    }
    Object.assign(item, patch);
    const [x, , z] = item.position;
    const halfWidth = state.scene.room.width / 2;
    const halfLength = state.scene.room.length / 2;
    item.position = [
      Math.max(-halfWidth + item.dimensions[0] * item.scale[0] / 2, Math.min(halfWidth - item.dimensions[0] * item.scale[0] / 2, x)),
      Math.max(0, item.position[1]),
      Math.max(-halfLength + item.dimensions[2] * item.scale[2] / 2, Math.min(halfLength - item.dimensions[2] * item.scale[2] / 2, z))
    ];
    const collidingIds = scene.furniture
      .filter((other) => other.id !== id)
      .filter((other) => {
        const dx = Math.abs(item.position[0] - other.position[0]);
        const dz = Math.abs(item.position[2] - other.position[2]);
        const overlapX = dx < (item.dimensions[0] * item.scale[0] + other.dimensions[0] * other.scale[0]) / 2;
        const overlapZ = dz < (item.dimensions[2] * item.scale[2] + other.dimensions[2] * other.scale[2]) / 2;
        return overlapX && overlapZ;
      })
      .map((other) => other.id);
    return { ...commit(state, scene), collidingIds };
  }),
  updateRoom: (patch) => set((state) => {
    const room = { ...state.scene.room, ...patch };
    room.width = Math.max(2, Math.min(30, room.width));
    room.length = Math.max(2, Math.min(30, room.length));
    room.height = Math.max(2, Math.min(10, room.height));
    room.lightIntensity = Math.max(0, Math.min(5, room.lightIntensity));
    for (const opening of state.scene.openings) {
      if (opening.wall === "back") room.width = Math.max(room.width, Math.abs(opening.offset) * 2 + opening.width);
      else room.length = Math.max(room.length, Math.abs(opening.offset) * 2 + opening.width);
      room.height = Math.max(room.height, opening.sillHeight + opening.height);
    }
    return commit(state, { ...copy(state.scene), room });
  }),
  removeFurniture: (id) => set((state) => {
    const scene = copy(state.scene);
    scene.furniture = scene.furniture.filter((item) => item.id !== id);
    return { ...commit(state, scene), selectedId: state.selectedId === id ? null : state.selectedId };
  }),
  duplicateFurniture: (id) => {
    const source = get().scene.furniture.find((item) => item.id === id);
    if (!source) return;
    const duplicate = copy({ version: 1, room: get().scene.room, furniture: [source], openings: [] }).furniture[0];
    duplicate.id = `${duplicate.assetId}-${crypto.randomUUID().slice(0, 8)}`;
    duplicate.position = [source.position[0] + 0.5, source.position[1], source.position[2] + 0.5];
    set((state) => {
      const scene = copy(state.scene);
      scene.furniture.push(duplicate);
      return { ...commit(state, scene), selectedId: duplicate.id };
    });
  },
  undo: () => set((state) => {
    if (!state.past.length) return state;
    const previous = state.past[state.past.length - 1];
    return {
      scene: previous,
      selectedId: previous.furniture.some((item) => item.id === state.selectedId) ? state.selectedId : null,
      selectedOpeningId: previous.openings.some((opening) => opening.id === state.selectedOpeningId) ? state.selectedOpeningId : null,
      past: state.past.slice(0, -1),
      future: [copy(state.scene), ...state.future]
    };
  }),
  redo: () => set((state) => {
    if (!state.future.length) return state;
    const [next, ...future] = state.future;
    return {
      scene: next,
      selectedId: next.furniture.some((item) => item.id === state.selectedId) ? state.selectedId : null,
      selectedOpeningId: next.openings.some((opening) => opening.id === state.selectedOpeningId) ? state.selectedOpeningId : null,
      past: [...state.past, copy(state.scene)],
      future
    };
  })
}));
