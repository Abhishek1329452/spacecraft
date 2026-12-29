import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import { Prisma, PrismaClient, ProjectRole } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { Redis } from "ioredis";
import { calculateBudget, hasProjectRole, sceneSchema, type Scene } from "@spacecraft/shared";
import { z } from "zod";

dotenv.config({ path: "../../.env" });
const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  API_PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379")
});
const env = envSchema.parse(process.env);
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
const app = express();
const server = createServer(app);
const io = new Server(server, { cors: { origin: env.WEB_ORIGIN, credentials: true } });
const redis = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });
redis.on("error", (error) => console.warn("Redis collaboration unavailable:", error.message));
const pubClient = redis;
const subClient = pubClient.duplicate();
void Promise.all([pubClient.connect(), subClient.connect()])
  .then(() => io.adapter(createAdapter(pubClient, subClient)))
  .catch(() => console.warn("Redis is unavailable; Socket.IO will use this process's in-memory adapter."));
type AuthRequest = Request & { userId?: string };
const tokenCookie = "spacecraft_session";

app.disable("x-powered-by");
app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));

function issueToken(userId: string) {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: "7d", jwtid: randomBytes(12).toString("hex") });
}

function routeId(req: Request): string {
  return z.string().min(1).max(100).parse(req.params.id);
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.[tokenCookie];
  if (!token) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload === "string" || typeof payload.sub !== "string") throw new Error("Invalid token.");
    req.userId = payload.sub;
    next();
  } catch {
    res.clearCookie(tokenCookie, { sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
    res.status(401).json({ error: "Session expired. Please sign in again." });
  }
}

async function projectRole(projectId: string, userId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { ownerId: true, members: { where: { userId }, select: { role: true } } }
  });
  if (!project) return null;
  return project.ownerId === userId ? ProjectRole.OWNER : project.members[0]?.role ?? null;
}

async function persistScene(tx: Prisma.TransactionClient, projectId: string, scene: Scene) {
  const room = await tx.room.upsert({
    where: { projectId },
    create: { projectId, ...scene.room },
    update: scene.room
  });
  await tx.furnitureInstance.deleteMany({ where: { roomId: room.id } });
  if (scene.furniture.length) {
    await tx.furnitureInstance.createMany({
      data: scene.furniture.map((item) => ({
        id: item.id,
        roomId: room.id,
        assetId: item.assetId,
        position: item.position,
        rotation: item.rotation,
        scale: item.scale,
        color: item.color,
        material: item.material,
        price: item.price
      }))
    });
  }
}

function requireRole(...roles: ProjectRole[]) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const role = req.userId ? await projectRole(routeId(req), req.userId) : null;
      if (!role) {
        res.status(404).json({ error: "Project not found." });
        return;
      }
      if (!hasProjectRole(role, roles)) {
        res.status(403).json({ error: "You do not have permission to change this project." });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.post("/api/auth/register", async (req, res, next) => {
  try {
    const input = z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
      password: z.string().min(10).max(128)
    }).parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await prisma.user.create({ data: { name: input.name, email: input.email, passwordHash } });
    res.cookie(tokenCookie, issueToken(user.id), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 24 * 60 * 60 * 1000
    });
    res.status(201).json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      res.status(409).json({ error: "An account with that email already exists." });
      return;
    }
    next(error);
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const input = z.object({ email: z.string().email().transform((value) => value.toLowerCase()), password: z.string().min(1).max(128) }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      res.status(401).json({ error: "Email or password is incorrect." });
      return;
    }
    res.cookie(tokenCookie, issueToken(user.id), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 24 * 60 * 60 * 1000
    });
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) { next(error); }
});

app.post("/api/auth/logout", (_req, res) => {
  res.clearCookie(tokenCookie, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  res.status(204).end();
});

app.get("/api/auth/me", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { id: true, name: true, email: true } });
    if (!user) { res.status(401).json({ error: "Account not found." }); return; }
    res.json({ user });
  } catch (error) { next(error); }
});

app.get("/api/projects", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const projects = await prisma.project.findMany({
      where: { OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
      orderBy: { updatedAt: "desc" },
      select: { id: true, name: true, scene: true, revision: true, updatedAt: true, ownerId: true }
    });
    res.json({ projects });
  } catch (error) { next(error); }
});

app.post("/api/projects", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({ name: z.string().trim().min(1).max(100).default("Untitled room"), scene: sceneSchema.optional() }).parse(req.body);
    const scene = input.scene ?? sceneSchema.parse({ version: 1, room: { width: 7, length: 8, height: 3, wallColor: "#e7e1d7", floorColor: "#b8946f", lightIntensity: 2.2 }, furniture: [] });
    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.project.create({ data: { name: input.name, ownerId: req.userId!, scene } });
      await persistScene(tx, created.id, scene);
      return created;
    });
    res.status(201).json({ project });
  } catch (error) { next(error); }
});

app.get("/api/projects/:id", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = routeId(req);
    const role = await projectRole(id, req.userId!);
    if (!role) { res.status(404).json({ error: "Project not found." }); return; }
    const project = await prisma.project.findUnique({ where: { id } });
    res.json({ project, role });
  } catch (error) { next(error); }
});

app.patch("/api/projects/:id", requireAuth, requireRole(ProjectRole.OWNER, ProjectRole.EDITOR), async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({ name: z.string().trim().min(1).max(100).optional() }).strict().parse(req.body);
    const project = await prisma.project.update({ where: { id: routeId(req) }, data: input });
    res.json({ project });
  } catch (error) { next(error); }
});

app.delete("/api/projects/:id", requireAuth, requireRole(ProjectRole.OWNER), async (req: AuthRequest, res, next) => {
  try {
    await prisma.project.delete({ where: { id: routeId(req) } });
    res.status(204).end();
  } catch (error) { next(error); }
});

app.post("/api/projects/:id/duplicate", requireAuth, requireRole(ProjectRole.OWNER, ProjectRole.EDITOR), async (req: AuthRequest, res, next) => {
  try {
    const source = await prisma.project.findUniqueOrThrow({ where: { id: routeId(req) } });
    const scene = sceneSchema.parse(source.scene);
    const project = await prisma.$transaction(async (tx) => {
      const duplicate = await tx.project.create({ data: { name: `${source.name} copy`, scene, ownerId: req.userId! } });
      await persistScene(tx, duplicate.id, scene);
      return duplicate;
    });
    res.status(201).json({ project });
  } catch (error) { next(error); }
});

app.put("/api/projects/:id/scene", requireAuth, requireRole(ProjectRole.OWNER, ProjectRole.EDITOR), async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({ scene: sceneSchema, expectedRevision: z.number().int().positive() }).parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const revision = input.expectedRevision + 1;
      const updated = await tx.project.updateMany({
        where: { id: routeId(req), revision: input.expectedRevision },
        data: { scene: input.scene, revision }
      });
      if (updated.count !== 1) return null;
      const project = await tx.project.findUniqueOrThrow({ where: { id: routeId(req) } });
      await persistScene(tx, project.id, input.scene);
      await tx.projectRevision.create({ data: { projectId: project.id, revision, scene: input.scene, authorId: req.userId! } });
      return project;
    });
    if (!result) { res.status(409).json({ error: "This project changed elsewhere. Reload before saving.", code: "REVISION_CONFLICT" }); return; }
    io.to(`project:${result.id}`).emit("project:revision", { revision: result.revision, scene: result.scene });
    res.json({ project: result });
  } catch (error) { next(error); }
});

app.get("/api/projects/:id/revisions", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = routeId(req);
    if (!(await projectRole(id, req.userId!))) { res.status(404).json({ error: "Project not found." }); return; }
    const revisions = await prisma.projectRevision.findMany({ where: { projectId: id }, orderBy: { revision: "desc" }, take: 50 });
    res.json({ revisions });
  } catch (error) { next(error); }
});

app.get("/api/projects/:id/rooms", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = routeId(req);
    if (!(await projectRole(id, req.userId!))) { res.status(404).json({ error: "Project not found." }); return; }
    const rooms = await prisma.projectRoom.findMany({ where: { projectId: id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    res.json({ rooms });
  } catch (error) { next(error); }
});

app.post("/api/projects/:id/rooms", requireAuth, requireRole(ProjectRole.OWNER, ProjectRole.EDITOR), async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({ name: z.string().trim().min(1).max(80), scene: sceneSchema }).parse(req.body);
    const projectId = routeId(req);
    const count = await prisma.projectRoom.count({ where: { projectId } });
    const room = await prisma.projectRoom.create({ data: { projectId, name: input.name, scene: input.scene, sortOrder: count } });
    res.status(201).json({ room });
  } catch (error) { next(error); }
});

app.patch("/api/projects/:id/rooms/:roomId", requireAuth, requireRole(ProjectRole.OWNER, ProjectRole.EDITOR), async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({ name: z.string().trim().min(1).max(80).optional(), scene: sceneSchema.optional() }).strict().parse(req.body);
    const room = await prisma.projectRoom.update({
      where: { id: z.string().min(1).max(100).parse(req.params.roomId) },
      data: input
    });
    res.json({ room });
  } catch (error) { next(error); }
});

app.delete("/api/projects/:id/rooms/:roomId", requireAuth, requireRole(ProjectRole.OWNER), async (req: AuthRequest, res, next) => {
  try {
    await prisma.projectRoom.delete({ where: { id: z.string().min(1).max(100).parse(req.params.roomId) } });
    res.status(204).end();
  } catch (error) { next(error); }
});

app.get("/api/projects/:id/moodboards", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = routeId(req);
    if (!(await projectRole(id, req.userId!))) { res.status(404).json({ error: "Project not found." }); return; }
    const moodboards = await prisma.moodboard.findMany({ where: { projectId: id }, orderBy: { updatedAt: "desc" } });
    res.json({ moodboards });
  } catch (error) { next(error); }
});

app.post("/api/projects/:id/moodboards", requireAuth, requireRole(ProjectRole.OWNER, ProjectRole.EDITOR), async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({
      name: z.string().trim().min(1).max(100),
      description: z.string().trim().max(2000).optional(),
      imageUrl: z.string().url().optional(),
      palette: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).max(12).default([])
    }).parse(req.body);
    const moodboard = await prisma.moodboard.create({ data: { projectId: routeId(req), ...input } });
    res.status(201).json({ moodboard });
  } catch (error) { next(error); }
});

app.get("/api/projects/:id/budget", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = routeId(req);
    if (!(await projectRole(id, req.userId!))) { res.status(404).json({ error: "Project not found." }); return; }
    const project = await prisma.project.findUniqueOrThrow({ where: { id }, select: { scene: true } });
    const scene = sceneSchema.parse(project.scene);
    res.json({ estimate: calculateBudget(scene.furniture), currency: "USD", disclaimer: "Illustrative furniture estimates." });
  } catch (error) { next(error); }
});

app.post("/api/projects/:id/invitations", requireAuth, requireRole(ProjectRole.OWNER), async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({ email: z.string().email(), role: z.enum(["EDITOR", "VIEWER"]) }).parse(req.body);
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const invitation = await prisma.projectInvitation.create({
      data: {
        projectId: routeId(req),
        email: input.email.toLowerCase(),
        role: input.role,
        tokenHash,
        createdById: req.userId!,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      },
      select: { id: true, email: true, role: true, expiresAt: true }
    });
    res.status(201).json({ invitation, inviteUrl: `${env.WEB_ORIGIN}/?invite=${token}` });
  } catch (error) { next(error); }
});

app.get("/api/projects/:id/invitations", requireAuth, requireRole(ProjectRole.OWNER), async (req: AuthRequest, res, next) => {
  try {
    const invitations = await prisma.projectInvitation.findMany({
      where: { projectId: routeId(req), acceptedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true }
    });
    res.json({ invitations });
  } catch (error) { next(error); }
});

app.delete("/api/projects/:id/invitations/:invitationId", requireAuth, requireRole(ProjectRole.OWNER), async (req: AuthRequest, res, next) => {
  try {
    const projectId = routeId(req);
    const invitationId = z.string().min(1).max(100).parse(req.params.invitationId);
    const deleted = await prisma.projectInvitation.deleteMany({ where: { id: invitationId, projectId } });
    if (!deleted.count) { res.status(404).json({ error: "Invitation not found." }); return; }
    res.status(204).end();
  } catch (error) { next(error); }
});

app.post("/api/invitations/:token/accept", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const token = z.string().min(32).max(128).parse(req.params.token);
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.userId! }, select: { id: true, email: true } });
    const accepted = await prisma.$transaction(async (tx) => {
      const invitation = await tx.projectInvitation.findUnique({ where: { tokenHash } });
      if (!invitation || invitation.expiresAt <= new Date() || invitation.acceptedAt) return null;
      if (invitation.email !== user.email) return "email-mismatch";
      await tx.projectMember.upsert({
        where: { projectId_userId: { projectId: invitation.projectId, userId: user.id } },
        update: { role: invitation.role },
        create: { projectId: invitation.projectId, userId: user.id, role: invitation.role }
      });
      await tx.projectInvitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date() } });
      return { projectId: invitation.projectId, role: invitation.role };
    });
    if (accepted === "email-mismatch") { res.status(403).json({ error: "Sign in with the email address this invitation was sent to." }); return; }
    if (!accepted) { res.status(410).json({ error: "This invitation is invalid, expired, or already used." }); return; }
    res.json({ invitation: accepted });
  } catch (error) { next(error); }
});

app.get("/api/furniture", async (_req, res, next) => {
  try { res.json({ furniture: await prisma.furnitureAsset.findMany({ orderBy: { category: "asc" } }) }); }
  catch (error) { next(error); }
});

app.get("/api/furniture/:id", async (req, res, next) => {
  try {
    const id = z.string().min(1).max(100).parse(req.params.id);
    const furniture = await prisma.furnitureAsset.findUnique({ where: { id } });
    if (!furniture) { res.status(404).json({ error: "Furniture asset not found." }); return; }
    res.json({ furniture });
  } catch (error) { next(error); }
});

app.get("/api/projects/:id/comments", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = routeId(req);
    if (!(await projectRole(id, req.userId!))) { res.status(404).json({ error: "Project not found." }); return; }
    const comments = await prisma.comment.findMany({ where: { projectId: id }, include: { author: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } });
    res.json({ comments });
  } catch (error) { next(error); }
});

app.post("/api/projects/:id/comments", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = routeId(req);
    if (!(await projectRole(id, req.userId!))) { res.status(404).json({ error: "Project not found." }); return; }
    const { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);
    const comment = await prisma.comment.create({ data: { projectId: id, authorId: req.userId!, body }, include: { author: { select: { id: true, name: true } } } });
    io.to(`project:${id}`).emit("comment:new", comment);
    res.status(201).json({ comment });
  } catch (error) { next(error); }
});

app.delete("/api/projects/:id/comments/:commentId", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = routeId(req);
    const role = await projectRole(id, req.userId!);
    if (!role) { res.status(404).json({ error: "Project not found." }); return; }
    const commentId = z.string().min(1).max(100).parse(req.params.commentId);
    const comment = await prisma.comment.findFirst({ where: { id: commentId, projectId: id } });
    if (!comment) { res.status(404).json({ error: "Comment not found." }); return; }
    if (comment.authorId !== req.userId && role !== ProjectRole.OWNER) {
      res.status(403).json({ error: "You can only remove your own comment." });
      return;
    }
    await prisma.comment.delete({ where: { id: commentId } });
    io.to(`project:${id}`).emit("comment:deleted", { id: commentId });
    res.status(204).end();
  } catch (error) { next(error); }
});

io.use(async (socket, next) => {
  try {
    const cookie = socket.handshake.headers.cookie?.split("; ").find((value) => value.startsWith(`${tokenCookie}=`))?.split("=")[1];
    if (!cookie) return next(new Error("Authentication required."));
    const payload = jwt.verify(decodeURIComponent(cookie), env.JWT_SECRET);
    if (typeof payload === "string" || typeof payload.sub !== "string") return next(new Error("Invalid session."));
    socket.data.userId = payload.sub;
    next();
  } catch { next(new Error("Authentication required.")); }
});

io.on("connection", (socket) => {
  socket.on("project:join", async (projectId: unknown, ack?: (result: { ok: boolean; role?: string; error?: string; online?: number }) => void) => {
    if (typeof projectId !== "string" || projectId.length > 100) { ack?.({ ok: false, error: "Invalid project." }); return; }
    try {
      const role = await projectRole(projectId, socket.data.userId as string);
      if (!role) { ack?.({ ok: false, error: "Project not found." }); return; }
      const room = `project:${projectId}`;
      socket.join(room);
      const participants = await io.in(room).fetchSockets();
      socket.to(room).emit("presence:join", { userId: socket.data.userId });
      ack?.({ ok: true, role, online: participants.length });
    } catch { ack?.({ ok: false, error: "Unable to join project." }); }
  });
  socket.on("presence:update", (data: { projectId?: unknown; selection?: unknown }) => {
    if (typeof data?.projectId !== "string" || typeof data.selection !== "string" || data.selection.length > 100) return;
    const room = `project:${data.projectId}`;
    if (socket.rooms.has(room)) socket.to(room).emit("presence:update", { selection: data.selection, userId: socket.data.userId });
  });
  socket.on("project:draft", async (data: { projectId?: unknown; scene?: unknown; revision?: unknown }) => {
    if (typeof data?.projectId !== "string" || typeof data.scene !== "object" || typeof data.revision !== "number") return;
    const room = `project:${data.projectId}`;
    if (!socket.rooms.has(room)) return;
    const role = await projectRole(data.projectId, socket.data.userId as string);
    if (role !== ProjectRole.OWNER && role !== ProjectRole.EDITOR) return;
    const parsed = sceneSchema.safeParse(data.scene);
    if (!parsed.success) return;
    socket.to(room).emit("project:draft", { scene: parsed.data, revision: data.revision, userId: socket.data.userId });
  });
  socket.on("disconnect", () => {
    for (const room of socket.rooms) {
      if (room.startsWith("project:")) socket.to(room).emit("presence:leave", { userId: socket.data.userId });
    }
  });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof z.ZodError) { res.status(400).json({ error: "Invalid request.", details: error.issues.map(({ path, message }) => ({ path, message })) }); return; }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") { res.status(404).json({ error: "Resource not found." }); return; }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") { res.status(409).json({ error: "A conflicting record already exists." }); return; }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") { res.status(400).json({ error: "The scene references an unknown furniture asset." }); return; }
  console.error("API request failed:", error);
  res.status(500).json({ error: "An unexpected server error occurred." });
});

server.listen(env.API_PORT, () => console.log(`SpaceCraft API listening on ${env.API_PORT}`));

process.on("SIGTERM", async () => {
  await prisma.$disconnect();
  server.close();
});
