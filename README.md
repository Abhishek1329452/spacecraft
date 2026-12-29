# SpaceCraft

SpaceCraft is a collaborative 3D interior design workspace. The repository is a TypeScript npm-workspaces monorepo with a Next.js web client, Express API, shared scene contracts, Prisma/PostgreSQL persistence, and local Docker services.

## Start locally

1. Install Node.js 22+ and Docker Desktop.
2. Copy `.env.example` to `.env`. Replace `JWT_SECRET` with a random value before using anything beyond local development.
3. Run `docker compose up -d`.
4. Run `npm install`, then `npm run db:generate`, `npm run db:migrate`, and `npm run db:seed`.
5. Run `npm run dev` and open <http://localhost:3000>.

The web app runs on port 3000 and the API on port 4000. Prisma is the durable source of truth; editor draft recovery can use local storage if the API is unavailable. Do not put real credentials in the seeded sample data.

To build either service image from the repository root, run `docker build -f apps/api/Dockerfile .` or `docker build -f apps/web/Dockerfile .`. Configure runtime environment variables in the deployment platform; build-only placeholder values are not runtime secrets.

## Workspace

- `apps/web`: Next.js app and interactive 3D design studio.
- `apps/api`: Express REST and Socket.IO service.
- `packages/shared`: validated scene and furniture contracts used on both sides.
- `prisma`: relational schema and illustrative seed catalog.
- `docs/architecture.md`: component and trust-boundary overview.

## Development checks

Use `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`. Database-backed API checks require the local PostgreSQL service and a migrated schema.
Use `npm run test:e2e` for Chromium editor journeys after installing the browser with `npx playwright install chromium`.
For the full containerized stack, run `docker compose up -d --build postgres redis migrate seed api web`. Migration and seed containers are expected to exit successfully after completing their one-shot jobs.

## Limitations

This is an MVP, not a production-ready SaaS. Review `TASKS.md` and `docs/api.md` for implemented and pending behavior. The editor supports configurable door and window openings on its back and left walls. Invitations produce links but do not send email; live presence and revision notifications are implemented but have not been tested with two authenticated sessions; Redis is not wired as a Socket.IO adapter. Multi-room projects, moodboards, multi-select, collision resolution, social login, object storage, production deployment, and an automated browser E2E suite remain pending.
