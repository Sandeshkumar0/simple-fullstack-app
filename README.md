# Daymark

Daymark is a full-stack task workspace built with React, Express, and SQLite. Create an account, save and edit tasks, mark them complete, and filter the list by status. The original greeting demo is available at the bottom of the page.

## Architecture

```mermaid
flowchart LR
  Browser[React / Vite] -->|Same-origin API| API[Express]
  API --> SQLite[(SQLite)]
  API -->|Bounded fetch| External[JSONPlaceholder]
```

| Path | Purpose |
| --- | --- |
| [client/](client/) | React workspace and development proxy |
| [server/](server/) | Express routes, sessions, SQLite and task services |
| [nginx/](nginx/) | Reverse proxy and rate limits for container deployment |
| [compose.yaml](compose.yaml) | Local full-stack environment |

This is a practical backend learning project: the reusable task flow shows authentication, owner-scoped CRUD, pagination, role checks and handling upstream timeouts. It is not a hosted multi-tenant SaaS.

## Run locally

Use Node.js 22.13 or later.

```sh
# Terminal 1, from the repository root
npm --prefix server ci
npm --prefix server start

# Terminal 2, from the repository root
npm --prefix client ci
npm --prefix client run dev
```

Open <http://localhost:5173>. Vite proxies the app’s requests to Express so the browser uses a single origin. Express listens on `127.0.0.1:5000` and creates `server/data/daymark.sqlite` on first launch. Change `PORT`, `HOST`, or `DATABASE_PATH` in `server/.env` when needed. Set `API_PROXY_TARGET` in `client/.env` if the API address changes.

## Learn the app

1. Create an account and sign in. Passwords use salted scrypt hashes, and the browser receives an HttpOnly, SameSite session cookie that expires after eight hours. Signing out revokes that session.
2. Add, edit, and complete a task. Express scopes each task query to the signed-in user. The task list supports filtering and cursor-based pagination.
3. Click **Fetch example** to try a server-side call to JSONPlaceholder. The backend maps the response and enforces a three-second deadline. You can save the example as your own task.
4. To try role-based authorization, promote a registered user from your terminal and reload the page to open **Admin overview**. The admin endpoint counts users and tasks across accounts.

```sh
npm --prefix server run admin -- learner@example.test
```

## API

| Method and path | Access | Behavior |
| --- | --- | --- |
| `GET /api/health` | Public | Reports the process health |
| `GET /api/ready` | Public | Checks that SQLite can answer a query |
| `POST /api/auth/register` | Public | Registers an `email` and `password` and starts a session |
| `POST /api/auth/login` | Public | Signs in with email and password |
| `POST /api/auth/logout` | Signed in | Revokes the session and clears its cookie |
| `GET /api/me` | Signed in | Returns the current account and role |
| `GET /api/tasks` | Signed in | Lists owned tasks with optional `status`, `limit`, and `before` |
| `POST /api/tasks` | Signed in | Adds a task from `title` |
| `GET /api/tasks/:id` | Owner | Reads a task |
| `PATCH /api/tasks/:id` | Owner | Updates `title`, `done`, or both |
| `DELETE /api/tasks/:id` | Owner | Deletes a task |
| `GET /api/integrations/example-todo` | Signed in | Fetches an example task |
| `GET /api/admin/stats` | Admin | Counts all users and tasks |
| `POST /hello` | Public | Returns the original greeting for a JSON `name` |

Pass `nextCursor` from a response as `before` to fetch the next page. Supported values of `status` are `all`, `open`, and `done`.

## Run with Docker Compose and Nginx

```sh
docker compose up --build
```

Open <http://127.0.0.1:8080>. Nginx serves the React build, forwards API requests, and applies per-IP rate limits. Express runs on the internal network, and a named Docker volume keeps the SQLite data across container restarts. Promote a Compose account with `docker compose exec api npm run admin -- learner@example.test`.

For an HTTPS deployment, set the API’s `PUBLIC_ORIGIN` to the external HTTPS origin and terminate TLS at the proxy. The API uses that origin to validate browser writes and marks the session cookie Secure.

## Verify

```sh
npm --prefix server test
npm --prefix client run lint
npm --prefix client run build
```

The tests exercise task ownership, admin checks, session expiry, SQLite persistence, input validation, and external API failures. The GitHub Actions workflow runs the same checks for changes to `main` and pull requests.
