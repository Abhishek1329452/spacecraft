# SpaceCraft architecture

## Runtime topology

```text
Next.js web client (3000)
  ├─ 3D renderer: React Three Fiber + Drei
  ├─ editor state: Zustand with undo history
  └─ REST / Socket.IO ── Express API (4000)
                            ├─ Zod validation and server-side project RBAC
                            ├─ Prisma ── PostgreSQL (durable users, projects, revisions)
                            └─ Socket.IO ── Redis adapter (ephemeral collaboration, optional)
```

PostgreSQL is the source of truth. Redis is for pub/sub and ephemeral presence only. Project operations and socket room membership must be authorized by the API; client-provided role values are never trusted.

## Data flow

The shared package owns the serializable scene format and input schemas. The browser keeps an undoable editor state and sends validated snapshots through the API. The scene snapshot includes furniture and wall openings; doors and windows are rendered from local procedural geometry and cut into the two modeled walls. The API authenticates requests, checks membership, and writes project and revision records in a transaction. Furniture geometry is generated locally from catalog definitions, so the first-run experience has no asset-storage dependency.

## Trust boundaries

- Browser storage is a recoverable draft, not an authorization source.
- API endpoints derive identity from a signed session token and query access from the database.
- Socket.IO events must repeat the same membership checks as REST operations.
- Errors returned to clients are sanitized; secrets are environment-provided.

## Deployment shape

Docker Compose provides PostgreSQL and Redis for development. Web and API are separate deployable services; production should use managed PostgreSQL/Redis, HTTPS, secure cookie/session settings, migrations as a release step, and an object store only if externally hosted models/renders are later introduced.
