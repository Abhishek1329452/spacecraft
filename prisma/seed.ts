import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { defaultScene } from "../packages/shared/src/index.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL must be set to seed SpaceCraft data.");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function main() {
  const demoPassword = await bcrypt.hash("SpaceCraft!2026", 12);
  const owner = await prisma.user.upsert({
    where: { email: "alex@spacecraft.demo" },
    update: {},
    create: { name: "Alex Morgan", email: "alex@spacecraft.demo", passwordHash: demoPassword }
  });
  const collaborator = await prisma.user.upsert({
    where: { email: "sam@spacecraft.demo" },
    update: {},
    create: { name: "Sam Rivera", email: "sam@spacecraft.demo", passwordHash: demoPassword }
  });
  const catalog = [
    ...defaultScene.furniture,
    { ...defaultScene.furniture[0], id: "sofa-02", assetId: "sofa-fjord", name: "Fjord Loveseat", category: "sofas" as const, dimensions: [1.8, 0.78, 0.9] as [number, number, number], price: 980, color: "#c5b49b", material: "linen" },
    { ...defaultScene.furniture[0], id: "sofa-03", assetId: "sofa-ellis", name: "Ellis Sectional", category: "sofas" as const, dimensions: [2.8, 0.82, 1.65] as [number, number, number], price: 2180, color: "#646c59", material: "woven" },
    { ...defaultScene.furniture[2], id: "chair-02", assetId: "chair-vik", name: "Vik Accent Chair", category: "chairs" as const, dimensions: [0.74, 0.82, 0.78] as [number, number, number], price: 420, color: "#b88c63", material: "oak" },
    { ...defaultScene.furniture[2], id: "chair-03", assetId: "chair-lina", name: "Lina Dining Chair", category: "chairs" as const, dimensions: [0.48, 0.82, 0.5] as [number, number, number], price: 230, color: "#ad8059", material: "oak" },
    { ...defaultScene.furniture[1], id: "table-02", assetId: "table-sindre", name: "Sindre Side Table", dimensions: [0.5, 0.52, 0.5] as [number, number, number], price: 190, color: "#bdb29f", material: "stone" },
    { ...defaultScene.furniture[1], id: "table-03", assetId: "table-aria", name: "Aria Dining Table", dimensions: [1.8, 0.76, 0.9] as [number, number, number], price: 890, color: "#aa805b", material: "oak" },
    { ...defaultScene.furniture[0], id: "bed-01", assetId: "bed-sloane", name: "Sloane Bed", category: "beds" as const, dimensions: [1.8, 0.55, 2.1] as [number, number, number], price: 1640, color: "#c7b9a6", material: "linen" },
    { ...defaultScene.furniture[0], id: "bed-02", assetId: "bed-nordic", name: "Nordic Single Bed", category: "beds" as const, dimensions: [1, 0.5, 2] as [number, number, number], price: 920, color: "#c8b69e", material: "oak" },
    { ...defaultScene.furniture[1], id: "storage-01", assetId: "storage-lund", name: "Lund Sideboard", category: "storage" as const, dimensions: [1.6, 0.82, 0.45] as [number, number, number], price: 840 },
    { ...defaultScene.furniture[1], id: "storage-02", assetId: "storage-elin", name: "Elin Bookcase", category: "storage" as const, dimensions: [0.92, 1.8, 0.36] as [number, number, number], price: 690 },
    { ...defaultScene.furniture[1], id: "storage-03", assetId: "storage-milo", name: "Milo Nightstand", category: "storage" as const, dimensions: [0.52, 0.58, 0.42] as [number, number, number], price: 280 },
    { ...defaultScene.furniture[2], id: "lamp-01", assetId: "lamp-aalto", name: "Aalto Floor Lamp", category: "lighting" as const, dimensions: [0.35, 1.65, 0.35] as [number, number, number], price: 240, color: "#d4bd96", material: "brass" },
    { ...defaultScene.furniture[2], id: "lamp-02", assetId: "lamp-mira", name: "Mira Table Lamp", category: "lighting" as const, dimensions: [0.28, 0.48, 0.28] as [number, number, number], price: 155, color: "#c9b797", material: "ceramic" },
    { ...defaultScene.furniture[2], id: "plant-01", assetId: "plant-olive", name: "Olive Tree", category: "plants" as const, dimensions: [0.7, 1.8, 0.7] as [number, number, number], price: 180, color: "#657557", material: "foliage" },
    { ...defaultScene.furniture[2], id: "plant-02", assetId: "plant-monstera", name: "Monstera", category: "plants" as const, dimensions: [0.55, 1, 0.55] as [number, number, number], price: 95, color: "#526e4e", material: "foliage" },
    { ...defaultScene.furniture[1], id: "rug-01", assetId: "rug-wool", name: "Wool Area Rug", category: "rugs" as const, dimensions: [2.4, 0.04, 1.8] as [number, number, number], price: 320, color: "#d7c6ae", material: "wool" },
    { ...defaultScene.furniture[1], id: "rug-02", assetId: "rug-jute", name: "Jute Runner", category: "rugs" as const, dimensions: [0.8, 0.035, 2] as [number, number, number], price: 145, color: "#c7a77b", material: "jute" },
    { ...defaultScene.furniture[1], id: "decor-01", assetId: "decor-vase", name: "Ceramic Vessel", category: "decor" as const, dimensions: [0.3, 0.4, 0.3] as [number, number, number], price: 68, color: "#d3c4ad", material: "ceramic" },
    { ...defaultScene.furniture[1], id: "decor-02", assetId: "decor-stool", name: "Sculpted Stool", category: "decor" as const, dimensions: [0.38, 0.42, 0.38] as [number, number, number], price: 130, color: "#bd9b73", material: "wood" }
  ];
  for (const item of catalog) {
    await prisma.furnitureAsset.upsert({
      where: { id: item.assetId },
      update: { name: item.name, category: item.category, dimensions: item.dimensions, price: item.price, color: item.color, material: item.material },
      create: { id: item.assetId, name: item.name, category: item.category, dimensions: item.dimensions, price: item.price, color: item.color, material: item.material }
    });
  }

  const project = await prisma.project.upsert({
    where: { id: "demo-living-room" },
    update: { name: "The Olive Residence", scene: defaultScene, revision: 1, ownerId: owner.id },
    create: { id: "demo-living-room", name: "The Olive Residence", scene: defaultScene, revision: 1, ownerId: owner.id }
  });
  await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId: project.id, userId: collaborator.id } },
    update: { role: "EDITOR" },
    create: { projectId: project.id, userId: collaborator.id, role: "EDITOR" }
  });
  await prisma.projectRoom.upsert({
    where: { projectId_name: { projectId: project.id, name: "Living room" } },
    update: { scene: defaultScene, sortOrder: 0 },
    create: { projectId: project.id, name: "Living room", scene: defaultScene, sortOrder: 0 }
  });
  await prisma.moodboard.upsert({
    where: { id: "demo-living-moodboard" },
    update: { name: "Olive living mood", description: "Warm oak, sage upholstery, stone and woven textures.", palette: ["#75805a", "#b8946f", "#d7c6ae", "#343a34"] },
    create: { id: "demo-living-moodboard", projectId: project.id, name: "Olive living mood", description: "Warm oak, sage upholstery, stone and woven textures.", palette: ["#75805a", "#b8946f", "#d7c6ae", "#343a34"] }
  });
}

main().finally(async () => prisma.$disconnect());
