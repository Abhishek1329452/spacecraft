# HTTP and realtime API

The Express service listens on `API_PORT` (default `4000`). JSON request bodies are limited to 1 MiB. Successful JSON responses use named properties such as `{ "project": ... }`; errors use `{ "error": "..." }`. Request validation errors return HTTP 400 and include safe path/message details. The `spacecraft_session` cookie is HttpOnly, SameSite=Lax, and Secure in production.

## Routes

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | Liveness check |
| POST | `/api/auth/register` | Public, rate-limited | Create account and sign in |
| POST | `/api/auth/login` | Public, rate-limited | Sign in |
| POST | `/api/auth/logout` | Public | Clear session cookie |
| GET | `/api/auth/me` | Signed in | Current profile |
| GET / POST | `/api/projects` | Signed in | List accessible projects / create project |
| GET / PATCH / DELETE | `/api/projects/:id` | Member / owner-or-editor / owner | Read, rename, delete |
| POST | `/api/projects/:id/duplicate` | Owner or editor | Duplicate a scene as a new owned project |
| PUT | `/api/projects/:id/scene` | Owner or editor | Validate and persist a scene using `expectedRevision` |
| GET | `/api/projects/:id/revisions` | Member | Latest 50 revisions |
| GET | `/api/projects/:id/budget` | Member | Scene-derived illustrative estimate |
| POST | `/api/projects/:id/invitations` | Owner | Create a seven-day, email-bound invitation link |
| POST | `/api/invitations/:token/accept` | Signed in | Accept an invitation matching the account email |
| GET | `/api/furniture` | Public | Seeded furniture asset catalog |
| GET | `/api/furniture/:id` | Public | Read one asset |
| GET / POST | `/api/projects/:id/comments` | Member | List / add comments |

Scene writes use optimistic revision checks and return HTTP 409 when the submitted revision is stale. Scene JSON is validated by the shared Zod contract and persisted both as the durable project snapshot and as relational room/furniture rows. Door and window openings are validated as part of the project scene snapshot; older scene payloads without an `openings` array load as having no openings.

## Socket.IO

Clients authenticate with the same HttpOnly session cookie. `project:join` checks database membership before room entry. `presence:update` only relays a bounded selection identifier from sockets already in the authorized room. Durable scene updates currently go through the validated REST scene endpoint; after commit, the API broadcasts `project:revision`. Comment creation also broadcasts `comment:new`.

The MVP does not send email, support revoking invitation links, render collaborator cursors, or configure the Socket.IO Redis adapter. Redis is included for local service topology but is not yet used by the API.
