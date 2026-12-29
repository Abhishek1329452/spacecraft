import { z } from "zod";

export const vectorSchema = z.tuple([z.number(), z.number(), z.number()]);

export const furnitureSchema = z.object({
  id: z.string().min(1),
  assetId: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(["sofas", "chairs", "tables", "beds", "storage", "lighting", "plants", "rugs", "decor"]),
  position: vectorSchema,
  rotation: vectorSchema,
  scale: vectorSchema,
  dimensions: vectorSchema,
  price: z.number().nonnegative(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  material: z.string().min(1)
});

export const roomSchema = z.object({
  width: z.number().min(2).max(30),
  length: z.number().min(2).max(30),
  height: z.number().min(2).max(10),
  wallColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  floorColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  lightIntensity: z.number().min(0).max(5)
});

export const openingSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["door", "window"]),
  wall: z.enum(["back", "left"]),
  offset: z.number(),
  width: z.number().min(0.4).max(4),
  height: z.number().min(0.5).max(4),
  sillHeight: z.number().min(0).max(10)
});

export const sceneSchema = z.object({
  version: z.literal(1),
  room: roomSchema,
  furniture: z.array(furnitureSchema).max(250),
  openings: z.array(openingSchema).max(24).default([])
}).superRefine((scene, context) => {
  const openingIds = new Set<string>();
  for (const [index, opening] of scene.openings.entries()) {
    if (openingIds.has(opening.id)) {
      context.addIssue({ code: "custom", path: ["openings", index, "id"], message: "Opening IDs must be unique within a scene." });
    }
    openingIds.add(opening.id);
    const wallLength = opening.wall === "back" ? scene.room.width : scene.room.length;
    if (Math.abs(opening.offset) + opening.width / 2 > wallLength / 2) {
      context.addIssue({ code: "custom", path: ["openings", index, "offset"], message: "Opening must fit within its wall." });
    }
    if (opening.sillHeight + opening.height > scene.room.height) {
      context.addIssue({ code: "custom", path: ["openings", index, "height"], message: "Opening must fit below the ceiling." });
    }
    if (opening.type === "door" && opening.sillHeight !== 0) {
      context.addIssue({ code: "custom", path: ["openings", index, "sillHeight"], message: "Doors must start at floor level." });
    }
    for (const [otherIndex, other] of scene.openings.entries()) {
      if (otherIndex >= index || other.wall !== opening.wall) continue;
      const horizontalOverlap = Math.abs(opening.offset - other.offset) < (opening.width + other.width) / 2;
      const verticalOverlap = Math.abs(opening.sillHeight - other.sillHeight) < (opening.height + other.height) / 2;
      if (horizontalOverlap && verticalOverlap) {
        context.addIssue({ code: "custom", path: ["openings", index], message: "Openings on the same wall cannot overlap." });
      }
    }
  }
});

export type FurnitureInstance = z.infer<typeof furnitureSchema>;
export type RoomSettings = z.infer<typeof roomSchema>;
export type RoomOpening = z.infer<typeof openingSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type ProjectAccessRole = "OWNER" | "EDITOR" | "VIEWER";

export function hasProjectRole(role: ProjectAccessRole | null | undefined, allowed: readonly ProjectAccessRole[]): boolean {
  return role !== null && role !== undefined && allowed.includes(role);
}

export const defaultScene: Scene = {
  version: 1,
  room: {
    width: 7,
    length: 8,
    height: 3,
    wallColor: "#e7e1d7",
    floorColor: "#b8946f",
    lightIntensity: 2.2
  },
  openings: [],
  furniture: [
    {
      id: "sample-sofa",
      assetId: "sofa-olso",
      name: "Olso Sofa",
      category: "sofas",
      position: [-1.25, 0, 0.6],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      dimensions: [2.4, 0.82, 0.95],
      price: 1290,
      color: "#75805a",
      material: "woven"
    },
    {
      id: "sample-table",
      assetId: "table-nord",
      name: "Nord Coffee Table",
      category: "tables",
      position: [0.1, 0, -0.75],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      dimensions: [1.25, 0.42, 0.72],
      price: 460,
      color: "#b68b62",
      material: "oak"
    },
    {
      id: "sample-chair",
      assetId: "chair-bergen",
      name: "Bergen Lounge Chair",
      category: "chairs",
      position: [1.7, 0, -0.55],
      rotation: [0, -0.55, 0],
      scale: [1, 1, 1],
      dimensions: [0.82, 0.84, 0.82],
      price: 580,
      color: "#d8cbb7",
      material: "linen"
    }
  ]
};

export function snapToGrid(value: number, gridSize: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(gridSize) || gridSize <= 0) {
    throw new RangeError("Grid size must be a positive finite number and value must be finite.");
  }
  return Math.round(value / gridSize) * gridSize;
}

export function calculateBudget(furniture: FurnitureInstance[]) {
  const categories = new Map<string, { quantity: number; total: number }>();
  for (const item of furniture) {
    const current = categories.get(item.category) ?? { quantity: 0, total: 0 };
    current.quantity += 1;
    current.total += item.price;
    categories.set(item.category, current);
  }
  return {
    total: furniture.reduce((total, item) => total + item.price, 0),
    categories: Array.from(categories, ([category, value]) => ({ category, ...value }))
  };
}
