"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import * as THREE from "three";
import { AnimatePresence, motion } from "framer-motion";
import {
  Armchair, ArrowDownToLine, ArrowLeftRight, Box, ChevronDown,
  CircleHelp, Copy, DoorOpen, Download, Eye, FileDown, FolderOpen, Grid2X2, Layers3, Lightbulb,
  LogIn, LogOut, Maximize2, Menu, Minus, MoreHorizontal, Move3D, Plus,
  Redo2, Rotate3D, Save, Search, Settings2, Share2, Sofa, Sparkles, Sun, Trash2, Undo2, Upload, UsersRound,
  X
} from "lucide-react";
import { calculateBudget, defaultScene, sceneSchema, type FurnitureInstance, type ProjectAccessRole, type RoomOpening, type Scene } from "@spacecraft/shared";
import { io } from "socket.io-client";
import { SceneCanvas } from "@/components/scene-canvas";
import { catalog, type CatalogItem } from "@/lib/catalog";
import { useEditor } from "@/lib/store";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const categories = ["all", "sofas", "chairs", "tables", "beds", "storage", "lighting", "plants", "rugs", "decor"] as const;
type User = { id: string; name: string; email: string };
type Project = { id: string; name: string; scene: Scene; revision: number; updatedAt: string };

class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...init?.headers }
    });
  } catch {
    throw new ApiError("The SpaceCraft API is unavailable. Check that the API service is running.", 0);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new ApiError(body.error ?? `Request failed (${response.status}).`, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function money(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}

function categoryName(value: string) {
  return value === "all" ? "Everything" : value.charAt(0).toUpperCase() + value.slice(1);
}

function CatalogGlyph({ name }: { name: string }) {
  const icon = name.startsWith("sofa") ? <Sofa /> : name.startsWith("chair") ? <Armchair /> : name.startsWith("lamp") ? <Lightbulb /> : name.startsWith("plant") ? <Sparkles /> : <Box />;
  return <div className={`catalog-art art-${name}`}>{icon}</div>;
}

function AuthDialog({ onClose, onAuthenticated }: { onClose: () => void; onAuthenticated: (user: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const body: Record<string, string> = {
      email: String(data.get("email") ?? ""),
      password: String(data.get("password") ?? "")
    };
    if (mode === "register") body.name = String(data.get("name") ?? "");
    try {
      const result = await api<{ user: User }>(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify(body) });
      onAuthenticated(result.user);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to complete sign in."); }
    finally { setBusy(false); }
  }
  return (
    <div className="dialog-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="icon-button dialog-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        <div className="brand-mark small"><Box size={19} /></div>
        <p className="eyebrow">YOUR DESIGN STUDIO</p>
        <h2 id="auth-title">{mode === "register" ? "Make room for ideas." : "Welcome back."}</h2>
        <p className="dialog-copy">Save your work in the cloud and pick up where you left off.</p>
        <form onSubmit={submit} className="auth-form">
          {mode === "register" && <label>Your name<input name="name" autoComplete="name" minLength={2} maxLength={80} required placeholder="Alex Morgan" /></label>}
          <label>Email address<input name="email" autoComplete="email" type="email" required placeholder="you@example.com" /></label>
          <label>Password<input name="password" autoComplete={mode === "register" ? "new-password" : "current-password"} type="password" minLength={mode === "register" ? 10 : 1} required placeholder={mode === "register" ? "At least 10 characters" : "Your password"} /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button wide" disabled={busy}>{busy ? "One moment…" : mode === "register" ? "Create your account" : "Sign in"}</button>
        </form>
        <p className="switch-auth">{mode === "register" ? "Already have an account?" : "New to SpaceCraft?"} <button onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>{mode === "register" ? "Sign in" : "Create account"}</button></p>
      </section>
    </div>
  );
}

export function Editor() {
  const scene = useEditor((state) => state.scene);
  const selectedId = useEditor((state) => state.selectedId);
  const selectedOpeningId = useEditor((state) => state.selectedOpeningId);
  const tool = useEditor((state) => state.tool);
  const past = useEditor((state) => state.past);
  const future = useEditor((state) => state.future);
  const addFurniture = useEditor((state) => state.addFurniture);
  const updateFurniture = useEditor((state) => state.updateFurniture);
  const updateRoom = useEditor((state) => state.updateRoom);
  const removeFurniture = useEditor((state) => state.removeFurniture);
  const duplicateFurniture = useEditor((state) => state.duplicateFurniture);
  const undo = useEditor((state) => state.undo);
  const redo = useEditor((state) => state.redo);
  const setTool = useEditor((state) => state.setTool);
  const toggleGrid = useEditor((state) => state.toggleGrid);
  const toggleSnapping = useEditor((state) => state.toggleSnapping);
  const toggleFloorPlan = useEditor((state) => state.toggleFloorPlan);
  const snapping = useEditor((state) => state.snapping);
  const floorPlan = useEditor((state) => state.floorPlan);
  const gridVisible = useEditor((state) => state.gridVisible);
  const hydrate = useEditor((state) => state.hydrate);
  const addOpening = useEditor((state) => state.addOpening);
  const updateOpening = useEditor((state) => state.updateOpening);
  const removeOpening = useEditor((state) => state.removeOpening);
  const selectOpening = useEditor((state) => state.selectOpening);

  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [projectName, setProjectName] = useState("The Olive Residence");
  const [user, setUser] = useState<User | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [collaboratorCount, setCollaboratorCount] = useState(0);
  const [remoteSelection, setRemoteSelection] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectRole, setProjectRole] = useState<"OWNER" | "EDITOR" | "VIEWER" | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const [shareEmail, setShareEmail] = useState("");
  const [shareRole, setShareRole] = useState<"EDITOR" | "VIEWER">("VIEWER");
  type Comment = { id: string; body: string; author: { id: string; name: string }; createdAt: string };
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState("");
  type ProjectRoom = { id: string; name: string; scene: Scene; sortOrder: number };
  type Moodboard = { id: string; name: string; description?: string | null; palette: string[]; imageUrl?: string | null };
  const [projectRooms, setProjectRooms] = useState<ProjectRoom[]>([]);
  const [moodboards, setMoodboards] = useState<Moodboard[]>([]);
  const [projectPanelOpen, setProjectPanelOpen] = useState<"rooms" | "moodboards" | null>(null);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(true);
  const [maxBudget, setMaxBudget] = useState(5000);
  const [rightTab, setRightTab] = useState("Properties");
  const [mobilePanel, setMobilePanel] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const handledInvite = useRef(false);
  const socketRef = useRef<ReturnType<typeof io> | null>(null);
  const sceneRef = useRef(scene);
  const projectRef = useRef(project);
  const savedSceneRef = useRef<string | null>(null);
  const active = scene.furniture.find((item) => item.id === selectedId) ?? null;
  const activeOpening = scene.openings.find((opening) => opening.id === selectedOpeningId) ?? null;
  const budget = useMemo(() => calculateBudget(scene.furniture), [scene.furniture]);
  const filtered = useMemo(() => catalog.filter((item) =>
    (filter === "all" || item.category === filter) &&
    `${item.name} ${item.category} ${item.material}`.toLowerCase().includes(search.toLowerCase())
  ), [filter, search]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("spacecraft-scene-v1");
      if (saved) {
        const parsed = sceneSchema.safeParse(JSON.parse(saved));
        if (parsed.success) hydrate(parsed.data);
      }
    } catch {
      queueMicrotask(() => setNotice("Your local draft could not be read. A fresh sample room is ready."));
    }
    api<{ user: User }>("/api/auth/me")
      .then(({ user: current }) => setUser(current))
      .catch((error: unknown) => {
        if (!(error instanceof ApiError && error.status === 401)) setNotice(error instanceof Error ? error.message : "Unable to connect to the API.");
      });
  // Hydrate only once on first render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try { localStorage.setItem("spacecraft-scene-v1", JSON.stringify(scene)); }
    catch { queueMicrotask(() => setNotice("This browser could not save the local draft. Export your scene JSON to keep a copy.")); }
  }, [scene]);

  useEffect(() => { sceneRef.current = scene; }, [scene]);
  useEffect(() => { projectRef.current = project; }, [project]);

  useEffect(() => {
    if (!shareOpen || !project || !user) return;
    api<{ comments: Comment[] }>(`/api/projects/${project.id}/comments`)
      .then(({ comments: loaded }) => setComments(loaded))
      .catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to load comments."));
  }, [shareOpen, project, user]);

  useEffect(() => {
    if (!project || !user) return;
    api<{ rooms: ProjectRoom[] }>(`/api/projects/${project.id}/rooms`)
      .then(({ rooms }) => setProjectRooms(rooms))
      .catch(() => setProjectRooms([]));
    api<{ moodboards: Moodboard[] }>(`/api/projects/${project.id}/moodboards`)
      .then(({ moodboards: loaded }) => setMoodboards(loaded))
      .catch(() => setMoodboards([]));
  }, [project, user]);

  useEffect(() => {
    if (!user) return;
    api<{ projects: Project[] }>("/api/projects")
      .then(({ projects: owned }) => setProjects(owned))
      .catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to load projects."));
  }, [user]);

  useEffect(() => {
    if (!user || !project) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      return;
    }
    const projectId = project.id;
    const socket = io(API_URL, { withCredentials: true });
    socketRef.current = socket;
    socket.on("disconnect", () => {
      setCollaboratorCount(0);
      setRemoteSelection("");
    });
    socket.on("connect", () => {
      socket.emit("project:join", projectId, (result: { ok: boolean; online?: number; error?: string }) => {
        if (!result.ok) { setNotice(result.error ?? "Unable to join live project updates."); return; }
        setCollaboratorCount(result.online ?? 1);
        socket.emit("presence:update", { projectId, selection: selectedId ?? "" });
      });
    });
    socket.on("connect_error", (error) => setNotice(`Live updates unavailable: ${error.message}`));
    socket.on("presence:join", () => setCollaboratorCount((count) => count + 1));
    socket.on("presence:leave", () => setCollaboratorCount((count) => Math.max(1, count - 1)));
    socket.on("presence:update", (presence: { selection: string }) => {
      setRemoteSelection(presence.selection ? "A collaborator is selecting a piece" : "");
    });
    socket.on("project:draft", (event: { scene: unknown; revision: number }) => {
      const validated = sceneSchema.safeParse(event.scene);
      if (!validated.success) return;
      const incoming = JSON.stringify(validated.data);
      if (savedSceneRef.current === incoming) return;
      const current = JSON.stringify(sceneRef.current);
      if (!savedSceneRef.current || savedSceneRef.current === current) {
        hydrate(validated.data);
        sceneRef.current = validated.data;
        setNotice("A collaborator is editing this project.");
      } else {
        setNotice("A collaborator is editing. Your unsaved changes are preserved.");
      }
    });
    socket.on("comment:new", (comment: Comment) => setComments((current) => current.some((entry) => entry.id === comment.id) ? current : [...current, comment]));
    socket.on("comment:deleted", (event: { id: string }) => setComments((current) => current.filter((comment) => comment.id !== event.id)));
    socket.on("project:revision", (event: { revision: number; scene: unknown }) => {
      const currentProject = projectRef.current;
      if (!currentProject || currentProject.id !== projectId || event.revision <= currentProject.revision) return;
      const validated = sceneSchema.safeParse(event.scene);
      if (!validated.success) { setNotice("A collaborator sent an invalid scene update. Your draft was kept."); return; }
      const incoming = JSON.stringify(validated.data);
      const current = JSON.stringify(sceneRef.current);
      if (incoming === current || savedSceneRef.current === current) {
        hydrate(validated.data);
        sceneRef.current = validated.data;
        savedSceneRef.current = incoming;
        setProject((existing) => existing?.id === projectId ? { ...existing, scene: validated.data, revision: event.revision } : existing);
        setNotice("A collaborator’s latest changes are now in your room.");
      } else {
        setNotice("A collaborator saved newer changes. Your edits are preserved; use Project actions → Reload latest version before saving.");
      }
    });
    return () => {
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  // The socket follows the active project, not each scene mutation.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, project?.id]);

  useEffect(() => {
    if (project?.id && socketRef.current?.connected) {
      socketRef.current.emit("presence:update", { projectId: project.id, selection: selectedId ?? "" });
    }
  }, [selectedId, project?.id]);

  useEffect(() => {
    if (!project?.id || !socketRef.current?.connected || projectRole === "VIEWER") return;
    const timer = window.setTimeout(() => {
      socketRef.current?.emit("project:draft", {
        projectId: project.id,
        revision: project.revision,
        scene
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [scene, project?.id, project?.revision, projectRole]);

  useEffect(() => {
    if (!user || handledInvite.current) return;
    const token = new URLSearchParams(window.location.search).get("invite");
    if (!token) return;
    handledInvite.current = true;
    api<{ invitation: { projectId: string; role: "OWNER" | "EDITOR" | "VIEWER" } }>(`/api/invitations/${encodeURIComponent(token)}/accept`, { method: "POST" })
      .then(async ({ invitation }) => {
        window.history.replaceState({}, "", window.location.pathname);
        await openProject(invitation.projectId);
        setNotice("Project invitation accepted.");
      })
      .catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to accept invitation."));
  // openProject reads current API state but is stable for the invitation's one-time flow.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d" && selectedId) { event.preventDefault(); duplicateFurniture(selectedId); }
      else if ((event.key === "Delete" || event.key === "Backspace") && selectedId) removeFurniture(selectedId);
      else if ((event.key === "Delete" || event.key === "Backspace") && selectedOpeningId) removeOpening(selectedOpeningId);
      else if (event.key.toLowerCase() === "v") setTool("select");
      else if (event.key.toLowerCase() === "m") setTool("translate");
      else if (event.key.toLowerCase() === "r") setTool("rotate");
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [redo, undo, selectedId, selectedOpeningId, duplicateFurniture, removeFurniture, removeOpening, setTool]);

  const save = useCallback(async () => {
    if (!user) { setNotice("Draft saved in this browser. Sign in to sync it to your account."); setAuthOpen(true); return; }
    setSaving(true);
    setNotice("");
    try {
      const validated = sceneSchema.parse(scene);
      sceneRef.current = validated;
      let nextProject = project;
      if (!nextProject) {
        const result = await api<{ project: Project }>("/api/projects", {
          method: "POST", body: JSON.stringify({ name: projectName, scene: validated })
        });
        nextProject = result.project;
      } else {
        const result = await api<{ project: Project }>(`/api/projects/${nextProject.id}/scene`, {
          method: "PUT", body: JSON.stringify({ scene: validated, expectedRevision: nextProject.revision })
        });
        nextProject = result.project;
      }
      setProject(nextProject);
      projectRef.current = nextProject;
      savedSceneRef.current = JSON.stringify(validated);
      setProjects((current) => [nextProject!, ...current.filter((entry) => entry.id !== nextProject!.id)]);
      setNotice("Saved to your projects.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to save this project.");
    } finally { setSaving(false); }
  }, [user, project, projectName, scene]);

  async function createProject() {
    if (!user) { setAuthOpen(true); setNotice("Sign in to create a cloud project."); return; }
    try {
      const result = await api<{ project: Project }>("/api/projects", {
        method: "POST", body: JSON.stringify({ name: "Untitled room", scene: defaultScene })
      });
      setProject(result.project);
      projectRef.current = result.project;
      setProjectRole("OWNER");
      savedSceneRef.current = JSON.stringify(result.project.scene);
      setProjectName(result.project.name);
      hydrate(result.project.scene);
      setProjects((current) => [result.project, ...current]);
      setNotice("New project created.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to create project."); }
  }

  async function openProject(value: string) {
    if (value === "draft") { setProject(null); projectRef.current = null; savedSceneRef.current = null; setProjectRole(null); setProjectName("The Olive Residence"); hydrate(defaultScene); return; }
    try {
      const result = await api<{ project: Project; role: ProjectAccessRole }>(`/api/projects/${value}`);
      const validated = sceneSchema.parse(result.project.scene);
      setProject(result.project);
      projectRef.current = result.project;
      savedSceneRef.current = JSON.stringify(validated);
      setProjectRole(result.role);
      setProjectName(result.project.name);
      setProjects((current) => [result.project, ...current.filter((entry) => entry.id !== result.project.id)]);
      if (result.role === "VIEWER") setTool("select");
      hydrate(validated);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to open project."); }
  }

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project) { setNotice("Save this project to your account before inviting a collaborator."); setShareOpen(false); return; }
    try {
      const result = await api<{ inviteUrl: string }>(`/api/projects/${project.id}/invitations`, { method: "POST", body: JSON.stringify({ email: shareEmail, role: shareRole }) });
      setInviteUrl(result.inviteUrl);
      setNotice("Invitation link created. Share it with your collaborator.");
      setShareEmail("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to invite this collaborator."); }
  }

  async function postComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project || !commentText.trim()) return;
    try {
      const result = await api<{ comment: Comment }>(`/api/projects/${project.id}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: commentText.trim() })
      });
      setComments((current) => [...current, result.comment]);
      setCommentText("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to add comment.");
    }
  }

  async function addProjectRoom() {
    if (!project) return;
    const name = window.prompt("Room name", `Room ${projectRooms.length + 1}`)?.trim();
    if (!name) return;
    try {
      const result = await api<{ room: ProjectRoom }>(`/api/projects/${project.id}/rooms`, {
        method: "POST",
        body: JSON.stringify({ name, scene: sceneSchema.parse(scene) })
      });
      setProjectRooms((current) => [...current, result.room]);
      setNotice(`Room “${name}” created.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to add room."); }
  }

  function openProjectRoom(room: ProjectRoom) {
    hydrate(sceneSchema.parse(room.scene));
    setProjectPanelOpen(null);
    setNotice(`Opened ${room.name}.`);
  }

  async function addMoodboard() {
    if (!project) return;
    const name = window.prompt("Mood board name", "New mood board")?.trim();
    if (!name) return;
    try {
      const result = await api<{ moodboard: Moodboard }>(`/api/projects/${project.id}/moodboards`, {
        method: "POST",
        body: JSON.stringify({ name, description: "Interior palette and material direction.", palette: ["#75805a", "#b8946f", "#d7c6ae", "#343a34"] })
      });
      setMoodboards((current) => [result.moodboard, ...current]);
      setNotice(`Mood board “${name}” created.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to add mood board."); }
  }

  function addItem(item: CatalogItem) {
    addFurniture({ assetId: item.assetId, name: item.name, category: item.category, dimensions: item.dimensions, price: item.price, color: item.color, material: item.material });
  }

  function downloadScene() {
    const blob = new Blob([JSON.stringify(scene, null, 2)], { type: "application/json" });
    downloadBlob(blob, `${slug(projectName)}-scene.json`);
  }

  async function exportGlb() {
    try {
      const [{ GLTFExporter }] = await Promise.all([import("three/examples/jsm/exporters/GLTFExporter.js")]);
      const root = new THREE.Group();
      root.name = projectName;
      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(scene.room.width, 0.04, scene.room.length),
        new THREE.MeshStandardMaterial({ color: scene.room.floorColor })
      );
      floor.position.y = -0.02;
      root.add(floor);
      for (const item of scene.furniture) {
        const [width, height, depth] = item.dimensions;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(width, height, depth),
          new THREE.MeshStandardMaterial({ color: item.color, roughness: 0.75 })
        );
        mesh.name = item.name;
        mesh.position.set(...item.position);
        mesh.position.y += height / 2;
        mesh.rotation.set(...item.rotation);
        mesh.scale.set(...item.scale);
        root.add(mesh);
      }
      const exporter = new GLTFExporter();
      exporter.parse(root, (result) => {
        if (result instanceof ArrayBuffer) downloadBlob(new Blob([result], { type: "model/gltf-binary" }), `${slug(projectName)}.glb`);
        else setNotice("This scene could not be binary-exported as GLB.");
      }, (error) => setNotice(error instanceof Error ? error.message : "GLB export failed."), { binary: true, onlyVisible: true });
      setNotice("GLB export started.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "GLB export is unavailable.");
    }
  }

  function exportBudget() {
    const lines = [["Name", "Category", "Quantity", "Estimated unit price", "Estimated line total"]];
    for (const category of budget.categories) {
      for (const item of scene.furniture.filter((entry) => entry.category === category.category)) lines.push([item.name, item.category, "1", item.price.toString(), item.price.toString()]);
    }
    const csv = lines.map((row) => row.map(csvCell).join(",")).join("\r\n");
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${slug(projectName)}-budget.csv`);
  }

  async function exportPng() {
    const canvas = document.querySelector<HTMLCanvasElement>(".viewport canvas");
    if (!canvas) { setNotice("The 3D viewport is not ready to export."); return; }
    try {
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, `${slug(projectName)}-render.png`);
        else setNotice("The browser could not export this render. Try again after the scene loads.");
      }, "image/png");
    } catch { setNotice("Image export was blocked by the browser. Try scene JSON export instead."); }
  }

  function importScene(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) { setNotice("Scene JSON must be smaller than 2 MB."); event.target.value = ""; return; }
    const reader = new FileReader();
    reader.onload = () => {
      try { hydrate(sceneSchema.parse(JSON.parse(String(reader.result)))); setProject(null); setNotice("Scene imported and validated."); }
      catch { setNotice("That file is not a valid SpaceCraft scene."); }
    };
    reader.onerror = () => setNotice("Unable to read the selected file.");
    reader.readAsText(file);
    event.target.value = "";
  }

  async function signOut() {
    try { await api("/api/auth/logout", { method: "POST" }); setUser(null); setProject(null); setProjects([]); setProjectRooms([]); setMoodboards([]); setProjectRole(null); setNotice("You have signed out. Your browser draft remains on this device."); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Unable to sign out."); }
  }

  async function renameProject() {
    if (!project || projectRole !== "OWNER") return;
    const name = window.prompt("Choose a name for this room", projectName)?.trim();
    if (!name || name === projectName) return;
    try {
      const { project: renamed } = await api<{ project: Project }>(`/api/projects/${project.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
      setProject(renamed);
      setProjectName(renamed.name);
      setProjects((current) => current.map((entry) => entry.id === renamed.id ? renamed : entry));
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to rename project."); }
  }

  async function duplicateProject() {
    if (!project) { setNotice("Save this draft before duplicating it."); return; }
    try {
      const { project: duplicate } = await api<{ project: Project }>(`/api/projects/${project.id}/duplicate`, { method: "POST" });
      setProject(duplicate);
      projectRef.current = duplicate;
      setProjectRole("OWNER");
      setProjectName(duplicate.name);
      savedSceneRef.current = JSON.stringify(duplicate.scene);
      hydrate(duplicate.scene);
      setProjects((current) => [duplicate, ...current]);
      setNotice("Project duplicated.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to duplicate project."); }
  }

  async function deleteProject() {
    if (!project || projectRole !== "OWNER" || !window.confirm(`Delete “${projectName}”? This cannot be undone.`)) return;
    try {
      await api(`/api/projects/${project.id}`, { method: "DELETE" });
      setProjects((current) => current.filter((entry) => entry.id !== project.id));
      setProject(null);
      projectRef.current = null;
      savedSceneRef.current = null;
      setProjectRole(null);
      setProjectName("The Olive Residence");
      hydrate(defaultScene);
      setNotice("Project deleted.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to delete project."); }
  }

  const changeVector = (key: "position" | "rotation" | "scale", index: number, value: number) => {
    if (!active) return;
    const next = [...active[key]] as [number, number, number];
    next[index] = value;
    updateFurniture(active.id, { [key]: next });
  };

  const roomControls = <RoomControls
    room={scene.room}
    updateRoom={updateRoom}
    openings={scene.openings}
    selectedOpeningId={selectedOpeningId}
    editable={projectRole !== "VIEWER"}
    onAdd={(type) => {
      if (!addOpening(type)) setNotice("There is not enough clear wall space for another opening.");
      else setRightTab("Room");
    }}
    onUpdate={(id, patch) => {
      if (!updateOpening(id, patch)) setNotice("That opening would extend beyond the wall or overlap another opening.");
    }}
    onSelect={selectOpening}
    onRemove={removeOpening}
  />;

  return (
    <main className="studio">
      <header className="topbar">
        <a className="brand" href="#" aria-label="SpaceCraft home"><span className="brand-mark"><Box size={21} strokeWidth={1.7} /></span><span>spacecraft<span className="brand-dot">.</span></span></a>
        <div className="top-divider" />
        <div className="project-selector">
          <FolderOpen size={17} />
          <select aria-label="Open project" value={project?.id ?? "draft"} onChange={(event) => openProject(event.target.value)}>
            <option value={project?.id ?? "draft"}>{projectName}</option>
            {projects.filter((entry) => entry.id !== project?.id).map((entry) => <option value={entry.id} key={entry.id}>{entry.name}</option>)}
          </select>
          <button className="icon-button top-project-add" title="New project" aria-label="New project" onClick={createProject}><Plus size={16} /></button>
          <div className="project-menu-container">
            <button className="icon-button top-project-add" title="Project actions" aria-label="Project actions" onClick={() => setProjectMenuOpen(!projectMenuOpen)}><MoreHorizontal size={16} /></button>
            {projectMenuOpen && <div className="project-menu">
              {projectRole === "OWNER" && <button onClick={() => { setProjectMenuOpen(false); void renameProject(); }}>Rename project</button>}
              {project && projectRole !== "VIEWER" && <button onClick={() => { setProjectMenuOpen(false); void duplicateProject(); }}>Duplicate project</button>}
              {project && <button onClick={() => { setProjectMenuOpen(false); setProjectPanelOpen("rooms"); }}>Rooms</button>}
              {project && <button onClick={() => { setProjectMenuOpen(false); setProjectPanelOpen("moodboards"); }}>Mood boards</button>}
              {project && <button onClick={() => { setProjectMenuOpen(false); void openProject(project.id); }}>Reload latest version</button>}
              {projectRole === "OWNER" && <button className="danger-action" onClick={() => { setProjectMenuOpen(false); void deleteProject(); }}>Delete project</button>}
              {!project && <button onClick={() => { setProjectMenuOpen(false); void createProject(); }}>Create cloud project</button>}
            </div>}
          </div>
        </div>
        <div className="top-spacer" />
        <button className="icon-button" title="Undo (Ctrl Z)" aria-label="Undo" onClick={undo} disabled={!past.length}><Undo2 size={17} /></button>
        <button className="icon-button" title="Redo (Ctrl Y)" aria-label="Redo" onClick={redo} disabled={!future.length}><Redo2 size={17} /></button>
        <span className="top-divider short" />
        <button className="quiet-button share-button" onClick={() => { setInviteUrl(""); setShareOpen(true); }} disabled={projectRole === "VIEWER"}><Share2 size={15} /> <span>Share</span></button>
        {user
          ? <button className="user-chip" title={`Signed in as ${user.email}`} onClick={signOut}><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="user-chip-label">{user.name.split(" ")[0]}</span><LogOut size={14} /></button>
          : <button className="quiet-button sign-in-button" onClick={() => setAuthOpen(true)}><LogIn size={15} /> <span>Sign in</span></button>}
        {project && user && <span className="presence-pill" title={remoteSelection || "Live project presence"}><UsersRound size={14} /> {collaboratorCount || 1} here</span>}
        <button className="primary-button save-button" onClick={save} disabled={saving || projectRole === "VIEWER"} title={projectRole === "VIEWER" ? "Viewers cannot save changes" : undefined}><Save size={15} /> <span>{saving ? "Saving…" : "Save project"}</span></button>
        <button className="icon-button mobile-menu" aria-label="Toggle furniture panel" onClick={() => setMobilePanel(!mobilePanel)}><Menu size={19} /></button>
      </header>

      <div className={`workbench ${projectRole === "VIEWER" ? "read-only" : ""}`}>
        <aside className={`library ${mobilePanel ? "mobile-open" : ""}`}>
          <div className="library-head">
            <div className="library-title-row"><div><p className="eyebrow">THE COLLECTION</p><h1>Furniture</h1></div><button className="icon-button subtle" aria-label="Furniture filters"><Settings2 size={17} /></button></div>
            <label className="searchbox"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a piece…" aria-label="Search furniture" /><kbd>⌘ K</kbd></label>
          </div>
          <div className="category-list" role="tablist" aria-label="Furniture category">
            {categories.map((category) => <button key={category} role="tab" aria-selected={filter === category} className={filter === category ? "category active" : "category"} onClick={() => setFilter(category)}>{categoryName(category)}</button>)}
          </div>
          <div className="catalog-scroll">
            <div className="result-caption">{filter === "all" ? "CURATED FOR YOUR ROOM" : categoryName(filter).toUpperCase()} <span>{filtered.length} pieces</span></div>
            {filtered.length
              ? <div className="catalog-grid">{filtered.map((item, index) => <motion.button
                initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.015, 0.12) }}
                key={item.assetId} className="catalog-card" onClick={() => addItem(item)} title={`Add ${item.name} to the room`}
              ><CatalogGlyph name={item.thumbnail} /><span className="catalog-name">{item.name}</span><span className="catalog-meta">{money(item.price)} <span className="add-circle"><Plus size={13} /></span></span></motion.button>)}</div>
              : <div className="empty-search"><Search size={20} /><p>No pieces found</p><span>Try another name or category.</span></div>}
          </div>
          <div className="library-footer"><span className="status-dot" /> {catalog.length} original pieces <span>·</span> estimate pricing</div>
        </aside>

        <section className="canvas-column" aria-label="3D room editor">
          <div className="canvas-topline">
            <div className="view-tools">
              <ToolButton label="Select" active={tool === "select"} onClick={() => setTool("select")}><Eye size={15} /></ToolButton>
              <ToolButton label="Move" active={tool === "translate"} onClick={() => setTool("translate")}><Move3D size={15} /></ToolButton>
              <ToolButton label="Rotate" active={tool === "rotate"} onClick={() => setTool("rotate")}><Rotate3D size={15} /></ToolButton>
              <ToolButton label="Scale" active={tool === "scale"} onClick={() => setTool("scale")}><Maximize2 size={14} /></ToolButton>
              <span className="toolbar-divider" />
              <ToolButton label={gridVisible ? "Hide grid" : "Show grid"} active={gridVisible} onClick={toggleGrid}><Grid2X2 size={15} /></ToolButton>
            </div>
            <div className="view-switch">
              <button onClick={() => floorPlan && toggleFloorPlan()} className={!floorPlan ? "selected" : ""}><Box size={14} /> 3D</button>
              <button onClick={() => !floorPlan && toggleFloorPlan()} className={floorPlan ? "selected" : ""}><Grid2X2 size={14} /> Floor plan</button>
            </div>
          </div>
          <div className="viewport"><SceneCanvas />
            <div className="viewport-hint"><span className="hint-orbit"><ArrowLeftRight size={14} /></span><span>Drag to orbit <i /> Scroll to zoom <i /> Click to select</span></div>
            <div className="canvas-bottom-left"><span className="canvas-live"><span /> LIVE PREVIEW</span><span>{scene.room.width.toFixed(1)} × {scene.room.length.toFixed(1)} m</span></div>
            <div className="canvas-bottom-right"><button title="Zoom out"><Minus size={14} /></button><span>100%</span><button title="Zoom in"><Plus size={14} /></button></div>
          </div>
          <div className="statusbar"><span><span className="status-dot" /> Saved locally</span><span className="status-separator">/</span><span>{scene.furniture.length + scene.openings.length} objects</span><span className="status-separator">/</span><span>{(scene.room.width * scene.room.length).toFixed(1)} m² room</span><span className="statusbar-spacer" /><button className={snapping ? "snap-on" : ""} onClick={toggleSnapping}><Grid2X2 size={13} /> Snap {snapping ? "on" : "off"}</button></div>
        </section>

        <aside className="properties">
          <div className="selected-object">
            <div className="object-preview"><CatalogGlyph name={active ? catalog.find((item) => item.assetId === active.assetId)?.thumbnail ?? "decor" : activeOpening?.type === "window" ? "window" : activeOpening ? "door" : "sofa"} /></div>
            <div className="object-title">{active ? <><h2>{active.name}</h2><p>{categoryName(active.category)} <span>·</span> {active.dimensions.map((value) => Math.round(value * 100)).join(" × ")} cm</p></> : activeOpening ? <><h2>{activeOpening.type === "door" ? "Door opening" : "Window opening"}</h2><p>{activeOpening.wall === "back" ? "Back wall" : "Left wall"} <span>·</span> {Math.round(activeOpening.width * 100)} × {Math.round(activeOpening.height * 100)} cm</p></> : <><h2>Room settings</h2><p>{projectRole === "VIEWER" ? "View-only project" : "Your room, your starting point"}</p></>}</div>
            {active && <button className="icon-button" aria-label="Delete selected item" title="Delete selected item" disabled={projectRole === "VIEWER"} onClick={() => removeFurniture(active.id)}><Trash2 size={16} /></button>}
            {activeOpening && <button className="icon-button" aria-label="Delete selected opening" title="Delete selected opening" disabled={projectRole === "VIEWER"} onClick={() => removeOpening(activeOpening.id)}><Trash2 size={16} /></button>}
          </div>
          <div className="property-tabs" role="tablist">
            {["Properties", "Materials", "Room"].map((tab) => {
              const selectedTab = rightTab === tab || (tab === "Room" && Boolean(activeOpening));
              return <button key={tab} role="tab" aria-selected={selectedTab} className={selectedTab ? "active" : ""} onClick={() => setRightTab(tab)}>{tab}</button>;
            })}
          </div>
          <div className="property-scroll">
            {activeOpening || rightTab === "Room" || (!active && rightTab === "Properties") ? roomControls : active && rightTab === "Properties" ? <>
              <section className="property-section">
                <SectionHeading icon={<Move3D size={15} />} title="Transform" />
                <VectorEditor label="Position · metres" values={active.position} step={0.05} onChange={(index, value) => changeVector("position", index, value)} />
                <VectorEditor label="Rotation · degrees" values={active.rotation.map((value) => value * 180 / Math.PI) as [number, number, number]} step={5} onChange={(index, value) => changeVector("rotation", index, value * Math.PI / 180)} />
                <VectorEditor label="Scale" values={active.scale} step={0.1} onChange={(index, value) => changeVector("scale", index, value)} />
              </section>
              <section className="property-section material-section">
                <SectionHeading icon={<Sparkles size={15} />} title="Color & finish" />
                <div className="swatches">{["#75805a", "#c5b49b", "#d9cbb6", "#a9815c", "#74736b", "#343a34"].map((color) => <button key={color} aria-label={`Set color ${color}`} title={color} className={active.color === color ? "swatch selected" : "swatch"} style={{ backgroundColor: color }} onClick={() => updateFurniture(active.id, { color })} />)}</div>
                <label className="select-label">Material<select value={active.material} onChange={(event) => updateFurniture(active.id, { material: event.target.value })}><option value="woven">Woven fabric</option><option value="linen">Linen</option><option value="boucle">Bouclé</option><option value="oak">Natural oak</option><option value="stone">Stone</option><option value="wool">Wool</option><option value="ceramic">Ceramic</option></select></label>
              </section>
              <section className="property-section object-actions"><button onClick={() => duplicateFurniture(active.id)}><Copy size={14} /> Duplicate piece</button><button onClick={() => removeFurniture(active.id)}><Trash2 size={14} /> Remove from room</button></section>
              <p className="price-note">Illustrative estimate <strong>{money(active.price)}</strong></p>
            </> : rightTab === "Materials" ? <MaterialPanel active={active} onColor={(color) => active && updateFurniture(active.id, { color })} /> : roomControls}
          </div>
          <div className="layers">
            <div className="layers-heading"><SectionHeading icon={<Layers3 size={15} />} title="Layers" /><span>{scene.furniture.length + scene.openings.length}</span></div>
            <div className="layer-list">{scene.furniture.length || scene.openings.length ? <>
              {scene.furniture.map((item) => <div key={item.id} className={selectedId === item.id ? "layer selected" : "layer"}>
                <button aria-label={`Select ${item.name}`} onClick={() => useEditor.getState().select(item.id)}><Eye size={14} /></button><span className="layer-swatch" style={{ background: item.color }} /><button className="layer-name" onClick={() => useEditor.getState().select(item.id)}>{item.name}</button><span className="layer-price">{money(item.price)}</span>
              </div>)}
              {scene.openings.map((opening) => <div key={opening.id} className={selectedOpeningId === opening.id ? "layer selected" : "layer"}>
                <button aria-label={`Select ${opening.type} opening`} onClick={() => selectOpening(opening.id)}><Eye size={14} /></button><span className="layer-swatch" style={{ background: opening.type === "window" ? "#b9d1d1" : "#a9815c" }} /><button className="layer-name" onClick={() => selectOpening(opening.id)}>{opening.type === "door" ? "Door opening" : "Window opening"}</button><span className="layer-price">{Math.round(opening.width * 100)} cm</span>
              </div>)}
            </> : <p className="no-layers">Add a piece from the collection.</p>}</div>
          </div>
          <div className={`budget-card ${budgetOpen ? "expanded" : ""}`}>
            <button className="budget-heading" onClick={() => setBudgetOpen(!budgetOpen)} aria-expanded={budgetOpen}>
              <span className="budget-icon"><Sparkles size={15} /></span><span><strong>Room budget</strong><small>Illustrative estimates</small></span><b>{money(budget.total)}</b><ChevronDown size={16} className={budgetOpen ? "chevron-open" : ""} />
            </button>
            {budgetOpen && <div className="budget-detail">
              {budget.categories.length ? budget.categories.map((row) => <div className="budget-row" key={row.category}><span>{categoryName(row.category)} <i>×{row.quantity}</i></span><b>{money(row.total)}</b></div>) : <p className="empty-budget">Add furniture to start your estimate.</p>}
              <label className="budget-limit">Your budget <span><span>$</span><input type="number" min="0" step="100" value={maxBudget} onChange={(event) => setMaxBudget(Number(event.target.value))} aria-label="Maximum budget" /></span></label>
              <div className={`budget-remaining ${budget.total > maxBudget ? "over" : ""}`}><span>{budget.total > maxBudget ? "Over budget" : "Budget remaining"}</span><strong>{money(Math.abs(maxBudget - budget.total))}</strong></div>
              <button className="export-budget" onClick={exportBudget}><FileDown size={14} /> Export itemized estimate <ArrowDownToLine size={13} /></button>
            </div>}
          </div>
        </aside>
      </div>

      <div className="floating-actions">
        <div className="quick-pill"><button title="Import scene JSON" onClick={() => importRef.current?.click()}><Upload size={15} /></button><button title="Export scene JSON" onClick={downloadScene}><Download size={15} /></button><button title="Export GLB model" onClick={exportGlb}><Box size={15} /></button><button title="Export PNG render" onClick={exportPng}><Sparkles size={15} /></button></div>
        <button className="help-button" title="Keyboard shortcuts: V select · M move · R rotate · Ctrl+Z undo"><CircleHelp size={17} /></button>
      </div>
      <input ref={importRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={importScene} />
      <AnimatePresence>{notice && <motion.div className="toast" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></motion.div>}</AnimatePresence>

      {authOpen && <AuthDialog onClose={() => setAuthOpen(false)} onAuthenticated={(authenticated) => { setUser(authenticated); setAuthOpen(false); setNotice(`Welcome, ${authenticated.name.split(" ")[0]}. Your cloud workspace is ready.`); }} />}
      {projectPanelOpen && <div className="dialog-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setProjectPanelOpen(null); }}>
        <section className="dialog-card project-panel-dialog" role="dialog" aria-modal="true">
          <button className="icon-button dialog-close" onClick={() => setProjectPanelOpen(null)} aria-label="Close"><X size={18} /></button>
          <p className="eyebrow">{projectName}</p>
          <h2>{projectPanelOpen === "rooms" ? "Project rooms" : "Mood boards"}</h2>
          {projectPanelOpen === "rooms" ? <>
            <div className="project-room-grid">
              {projectRooms.map((room) => <button key={room.id} className="project-card" onClick={() => openProjectRoom(room)}><span className="project-card-preview"><Box size={28} /></span><strong>{room.name}</strong><small>{room.scene.room.width} × {room.scene.room.length} m</small></button>)}
              {!projectRooms.length && <p className="empty-project-panel">No rooms saved yet.</p>}
            </div>
            {projectRole !== "VIEWER" && <button className="primary-button wide" onClick={addProjectRoom}><Plus size={15} /> Add room</button>}
          </> : <>
            <div className="moodboard-grid">
              {moodboards.map((board) => <article className="moodboard-card" key={board.id}>
                <div className="moodboard-swatches">{board.palette.map((color) => <span key={color} style={{ background: color }} />)}</div>
                <strong>{board.name}</strong>
                {board.description && <p>{board.description}</p>}
              </article>)}
              {!moodboards.length && <p className="empty-project-panel">No mood boards yet.</p>}
            </div>
            {projectRole !== "VIEWER" && <button className="primary-button wide" onClick={addMoodboard}><Plus size={15} /> Add mood board</button>}
          </>}
        </section>
      </div>}
      {shareOpen && <div className="dialog-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShareOpen(false); }}>
        <section className="dialog-card share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-title">
          <button className="icon-button dialog-close" onClick={() => setShareOpen(false)} aria-label="Close"><X size={18} /></button>
          <div className="brand-mark small"><Share2 size={17} /></div><p className="eyebrow">COLLABORATE</p><h2 id="share-title">Bring someone in.</h2><p className="dialog-copy">Create a secure, seven-day invitation link. The invited person signs in or registers with that email to accept.</p>
          {inviteUrl ? <div className="invite-created"><p>Invitation is ready. This link is valid for 7 days and only the invited email can accept it.</p><input readOnly value={inviteUrl} onFocus={(event) => event.currentTarget.select()} aria-label="Invitation link" /><button className="primary-button wide" onClick={async () => { try { await navigator.clipboard.writeText(inviteUrl); setNotice("Invitation link copied."); } catch { setNotice("Select and copy the invitation link above."); } }}><Copy size={15} /> Copy invitation link</button></div>
            : <form className="auth-form" onSubmit={invite}><label>Collaborator email<input type="email" required value={shareEmail} onChange={(event) => setShareEmail(event.target.value)} placeholder="designer@example.com" /></label><label>Access level<select value={shareRole} onChange={(event) => setShareRole(event.target.value as "EDITOR" | "VIEWER")}><option value="VIEWER">Viewer · can view and comment</option><option value="EDITOR">Editor · can make changes</option></select></label><button className="primary-button wide"><Share2 size={15} /> Create invitation link</button></form>}
          {project && <div className="comment-panel">
            <div className="comment-heading"><strong>Project comments</strong><span>{comments.length}</span></div>
            <div className="comment-list">
              {comments.length ? comments.map((comment) => <article className="comment-row" key={comment.id}>
                <span className="comment-avatar">{comment.author.name.slice(0, 1).toUpperCase()}</span>
                <div><strong>{comment.author.name}</strong><p>{comment.body}</p></div>
              </article>) : <p className="empty-comments">No comments yet.</p>}
            </div>
            {projectRole !== "VIEWER" || projectRole === "VIEWER" ? <form className="comment-form" onSubmit={postComment}>
              <input value={commentText} maxLength={2000} onChange={(event) => setCommentText(event.target.value)} placeholder="Leave a comment…" aria-label="Comment" />
              <button type="submit" aria-label="Post comment"><ArrowDownToLine size={14} /></button>
            </form> : null}
          </div>}
        </section>
      </div>}
    </main>
  );
}

function ToolButton({ children, label, active, onClick }: { children: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return <button className={`tool-button ${active ? "active" : ""}`} aria-label={label} title={label} onClick={onClick}>{children}<span>{label}</span></button>;
}

function SectionHeading({ icon, title }: { icon: React.ReactNode; title: string }) {
  return <h3 className="section-heading"><span>{icon}</span>{title}</h3>;
}

function VectorEditor({ label, values, step, onChange }: { label: string; values: [number, number, number]; step: number; onChange: (index: number, value: number) => void }) {
  return <div className="vector-editor"><span className="field-label">{label}</span><div className="axis-fields">{values.map((value, index) => <label key={index}><span>{["X", "Y", "Z"][index]}</span><input type="number" step={step} value={Number(value.toFixed(2))} onChange={(event) => onChange(index, Number(event.target.value))} /></label>)}</div></div>;
}

function RoomControls({
  room, updateRoom, openings, selectedOpeningId, editable, onAdd, onUpdate, onSelect, onRemove
}: {
  room: Scene["room"];
  updateRoom: (patch: Partial<Scene["room"]>) => void;
  openings: RoomOpening[];
  selectedOpeningId: string | null;
  editable: boolean;
  onAdd: (type: RoomOpening["type"]) => void;
  onUpdate: (id: string, patch: Partial<RoomOpening>) => void;
  onSelect: (id: string | null) => void;
  onRemove: (id: string) => void;
}) {
  const selected = openings.find((opening) => opening.id === selectedOpeningId) ?? null;
  return <>
    <section className="property-section"><SectionHeading icon={<DoorOpen size={15} />} title="Room dimensions" />
      <div className="room-inputs">{(["width", "length", "height"] as const).map((key) => <label key={key}><span>{key}</span><div><input type="number" min="2" max={key === "height" ? 10 : 30} step="0.5" value={room[key]} onChange={(event) => updateRoom({ [key]: Number(event.target.value) })} /><small>m</small></div></label>)}</div>
      <div className="area-readout"><span>Floor area</span><strong>{(room.width * room.length).toFixed(1)} m²</strong></div>
    </section>
    <section className="property-section"><SectionHeading icon={<Sparkles size={15} />} title="Finishes" />
      <label className="color-control"><span>Wall color</span><span><input type="color" value={room.wallColor} onChange={(event) => updateRoom({ wallColor: event.target.value })} /><code>{room.wallColor}</code></span></label>
      <label className="color-control"><span>Floor finish</span><span><input type="color" value={room.floorColor} onChange={(event) => updateRoom({ floorColor: event.target.value })} /><code>{room.floorColor}</code></span></label>
    </section>
    <section className="property-section"><SectionHeading icon={<Sun size={15} />} title="Lighting" /><label className="range-control"><span>Natural light <b>{room.lightIntensity.toFixed(1)}</b></span><input type="range" min="0" max="5" step="0.1" value={room.lightIntensity} onChange={(event) => updateRoom({ lightIntensity: Number(event.target.value) })} /></label></section>
    <section className="property-section openings-section">
      <SectionHeading icon={<DoorOpen size={15} />} title="Doors & windows" />
      <p className="panel-copy">Add openings to the back or left wall. They cut through the wall and are saved with the scene.</p>
      <div className="opening-add-actions">
        <button disabled={!editable} onClick={() => onAdd("door")}><Plus size={14} /> Add door</button>
        <button disabled={!editable} onClick={() => onAdd("window")}><Plus size={14} /> Add window</button>
      </div>
      {openings.length > 0 && <div className="opening-list">
        {openings.map((opening) => <button
          key={opening.id}
          className={opening.id === selectedOpeningId ? "opening-row selected" : "opening-row"}
          onClick={() => onSelect(opening.id)}
        >
          <span className={`opening-type-icon ${opening.type}`} />
          <span>{opening.type === "door" ? "Door" : "Window"} · {opening.wall === "back" ? "Back" : "Left"}</span>
          <small>{Math.round(opening.width * 100)} × {Math.round(opening.height * 100)} cm</small>
        </button>)}
      </div>}
      {selected && <div className="opening-editor">
        <label className="select-label">Wall<select disabled={!editable} value={selected.wall} onChange={(event) => onUpdate(selected.id, { wall: event.target.value as RoomOpening["wall"] })}><option value="back">Back wall</option><option value="left">Left wall</option></select></label>
        <div className="room-inputs opening-dimensions">
          <label><span>Width</span><div><input disabled={!editable} type="number" min="0.4" max="4" step="0.05" value={selected.width} onChange={(event) => onUpdate(selected.id, { width: Number(event.target.value) })} /><small>m</small></div></label>
          <label><span>Height</span><div><input disabled={!editable} type="number" min="0.5" max="4" step="0.05" value={selected.height} onChange={(event) => onUpdate(selected.id, { height: Number(event.target.value) })} /><small>m</small></div></label>
        </div>
        <div className="room-inputs opening-dimensions">
          {selected.type === "window" && <label><span>Sill height</span><div><input disabled={!editable} type="number" min="0" max={Math.max(0, room.height - selected.height)} step="0.05" value={selected.sillHeight} onChange={(event) => onUpdate(selected.id, { sillHeight: Number(event.target.value) })} /><small>m</small></div></label>}
          <label><span>Along wall</span><div><input disabled={!editable} type="number" min={-(selected.wall === "back" ? room.width : room.length) / 2 + selected.width / 2} max={(selected.wall === "back" ? room.width : room.length) / 2 - selected.width / 2} step="0.05" value={selected.offset} onChange={(event) => onUpdate(selected.id, { offset: Number(event.target.value) })} /><small>m</small></div></label>
        </div>
        {editable && <button className="remove-opening" onClick={() => onRemove(selected.id)}><Trash2 size={13} /> Remove opening</button>}
      </div>}
    </section>
  </>;
}

function MaterialPanel({ active, onColor }: { active: FurnitureInstance | null; onColor: (color: string) => void }) {
  return <section className="property-section material-section"><SectionHeading icon={<Sparkles size={15} />} title="Finishes & materials" />
    {active ? <><p className="panel-copy">Choose a finish for {active.name}. The procedural preview updates in the room.</p><div className="swatches large-swatches">{["#75805a", "#c5b49b", "#d9cbb6", "#a9815c", "#74736b", "#343a34", "#a76b53", "#8d9ba0"].map((color) => <button key={color} className={active.color === color ? "swatch selected" : "swatch"} aria-label={`Set color ${color}`} style={{ backgroundColor: color }} onClick={() => onColor(color)} />)}</div><p className="material-chip"><span className="material-dot" /> {active.material} finish <span>·</span> custom color</p></> : <p className="empty-properties">Select a piece in your room to explore its material options.</p>}
  </section>;
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "spacecraft-room";
}
