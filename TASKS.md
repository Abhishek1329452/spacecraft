# SpaceCraft implementation status

## Milestones
- [x] Foundation: npm workspaces, shared TypeScript contracts, app skeleton, local services, and architecture notes.
- [x] Phase 1 implementation: authentication, project API and ownership/role checks, Prisma data model, and application layout.
- [x] Phase 2 implementation: React Three Fiber viewport, procedural furniture catalog, and single-object transform controls.
- [x] Phase 3 implementation: room controls, snapping, undo/redo, local draft recovery, and project scene persistence.
- [x] Architectural openings: add and configure doors/windows on the two modeled walls; cut real openings through wall geometry, with scene validation and undo/redo.
- [x] Infrastructure code: initial Prisma migration SQL, Docker Compose, Redis Socket.IO adapter support, demo seed users/catalog/project/rooms/moodboard, and CI database services.
- [x] Collaboration data: live scene draft events, comment add/list/delete events, invitation revoke API, project rooms, and moodboards API/UI.
- [x] Editor safety: multi-selection state, collision detection data, GLB export, and Playwright browser tests.
- [x] Runtime verified: Docker Compose, PostgreSQL migration/seed, Redis PING, live API auth/project persistence, revision conflicts, comments, rooms, moodboards, invitation revoke, and two-client Socket.IO presence/draft broadcast.
- [ ] Phase 4 completion: invitation-based sharing, comments, and live collaboration; two-user validation and reliable concurrent editing are still pending.
- [x] Phase 5 core: budget estimates, CSV/JSON/PNG export/import, and responsive editor UI.
- [ ] Phase 6 completion: database-backed verification, browser E2E, production deployment, and collaboration/security validation.

## Current implementation boundaries
- PostgreSQL is the intended durable store; browser local storage is used for draft recovery when no saved project is active.
- Furniture uses original procedural geometry and illustrative price estimates.
- API auth and role checks are implemented. Database-backed registration and project flows require a running PostgreSQL/Redis stack.
- Invitations generate permissioned links but do not send email. Socket.IO supports project authorization, presence, and revision notifications; Redis is not wired as an adapter.
- Docker-backed migration, seed, API, web, Redis, and PostgreSQL startup are verified locally.
- Two Socket.IO clients joined the same project and verified presence count 1→2 plus live draft broadcast.
- Licensed external GLB assets and real product photography are not included; procedural furniture remains the verified fallback.
- Invitation revoke API is implemented, but production email delivery and revocation UI require user/configuration work.
- Multi-select UI and collision response are partially implemented at editor-state level; full 3D viewport box-selection and collision prevention need dedicated interaction testing.
- Production deployment and public hosting require platform credentials.
- Production deployment and end-user testing have not been performed.

## Verification log
- `npm run lint` passed for web and API.
- `npm run typecheck` passed for shared, API, and web.
- `npm test` passed: 10 tests across shared contracts, editor state, and API role policy, including opening validation and history behavior.
- `npm run build` passed for shared, API, and the Next.js production app.
- `npm run test:e2e` passed 2 Chromium journeys: furniture budget/undo/redo and door/window opening lifecycle.
- `npm audit` and `npm audit --omit=dev` both report zero vulnerabilities.
- Browser smoke check rendered the editor and verified add-item budget updates plus undo/redo; API-backed actions showed the expected unavailable-API notice because local environment variables and PostgreSQL were not configured.
- Prisma client generation and schema validation passed previously; migrations, seed execution, and DB-backed routes remain unverified.
- Docker Compose could not start because Docker Desktop's Linux engine was unavailable.
