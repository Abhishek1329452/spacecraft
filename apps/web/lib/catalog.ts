import type { FurnitureInstance } from "@spacecraft/shared";

export type CatalogItem = Omit<FurnitureInstance, "id" | "position" | "rotation" | "scale"> & { thumbnail: string };

export const catalog: CatalogItem[] = [
  { assetId: "sofa-olso", name: "Olso Sofa", category: "sofas", dimensions: [2.4, 0.82, 0.95], price: 1290, color: "#75805a", material: "woven", thumbnail: "sofa" },
  { assetId: "sofa-fjord", name: "Fjord Loveseat", category: "sofas", dimensions: [1.8, 0.78, 0.9], price: 980, color: "#c5b49b", material: "linen", thumbnail: "sofa" },
  { assetId: "sofa-ellis", name: "Ellis Sectional", category: "sofas", dimensions: [2.8, 0.82, 1.65], price: 2180, color: "#646c59", material: "woven", thumbnail: "sofa" },
  { assetId: "chair-bergen", name: "Bergen Lounge Chair", category: "chairs", dimensions: [0.82, 0.84, 0.82], price: 580, color: "#d8cbb7", material: "boucle", thumbnail: "chair" },
  { assetId: "chair-vik", name: "Vik Accent Chair", category: "chairs", dimensions: [0.74, 0.82, 0.78], price: 420, color: "#b88c63", material: "oak", thumbnail: "chair" },
  { assetId: "chair-lina", name: "Lina Dining Chair", category: "chairs", dimensions: [0.48, 0.82, 0.5], price: 230, color: "#ad8059", material: "oak", thumbnail: "chair" },
  { assetId: "table-nord", name: "Nord Coffee Table", category: "tables", dimensions: [1.25, 0.42, 0.72], price: 460, color: "#b68b62", material: "oak", thumbnail: "table" },
  { assetId: "table-sindre", name: "Sindre Side Table", category: "tables", dimensions: [0.5, 0.52, 0.5], price: 190, color: "#bdb29f", material: "stone", thumbnail: "table" },
  { assetId: "table-aria", name: "Aria Dining Table", category: "tables", dimensions: [1.8, 0.76, 0.9], price: 890, color: "#aa805b", material: "oak", thumbnail: "table" },
  { assetId: "bed-sloane", name: "Sloane Bed", category: "beds", dimensions: [1.8, 0.55, 2.1], price: 1640, color: "#c7b9a6", material: "linen", thumbnail: "bed" },
  { assetId: "bed-nordic", name: "Nordic Single Bed", category: "beds", dimensions: [1.0, 0.5, 2.0], price: 920, color: "#c8b69e", material: "oak", thumbnail: "bed" },
  { assetId: "storage-lund", name: "Lund Sideboard", category: "storage", dimensions: [1.6, 0.82, 0.45], price: 840, color: "#b58c66", material: "oak", thumbnail: "storage" },
  { assetId: "storage-elin", name: "Elin Bookcase", category: "storage", dimensions: [0.92, 1.8, 0.36], price: 690, color: "#ab825e", material: "oak", thumbnail: "storage" },
  { assetId: "storage-milo", name: "Milo Nightstand", category: "storage", dimensions: [0.52, 0.58, 0.42], price: 280, color: "#b58c66", material: "oak", thumbnail: "storage" },
  { assetId: "lamp-aalto", name: "Aalto Floor Lamp", category: "lighting", dimensions: [0.35, 1.65, 0.35], price: 240, color: "#d4bd96", material: "brass", thumbnail: "lamp" },
  { assetId: "lamp-mira", name: "Mira Table Lamp", category: "lighting", dimensions: [0.28, 0.48, 0.28], price: 155, color: "#c9b797", material: "ceramic", thumbnail: "lamp" },
  { assetId: "plant-olive", name: "Olive Tree", category: "plants", dimensions: [0.7, 1.8, 0.7], price: 180, color: "#657557", material: "foliage", thumbnail: "plant" },
  { assetId: "plant-monstera", name: "Monstera", category: "plants", dimensions: [0.55, 1.0, 0.55], price: 95, color: "#526e4e", material: "foliage", thumbnail: "plant" },
  { assetId: "rug-wool", name: "Wool Area Rug", category: "rugs", dimensions: [2.4, 0.04, 1.8], price: 320, color: "#d7c6ae", material: "wool", thumbnail: "rug" },
  { assetId: "rug-jute", name: "Jute Runner", category: "rugs", dimensions: [0.8, 0.035, 2.0], price: 145, color: "#c7a77b", material: "jute", thumbnail: "rug" },
  { assetId: "decor-vase", name: "Ceramic Vessel", category: "decor", dimensions: [0.3, 0.4, 0.3], price: 68, color: "#d3c4ad", material: "ceramic", thumbnail: "decor" },
  { assetId: "decor-stool", name: "Sculpted Stool", category: "decor", dimensions: [0.38, 0.42, 0.38], price: 130, color: "#bd9b73", material: "wood", thumbnail: "decor" }
];
