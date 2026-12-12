# Simple full-stack greeting app

React/Vite client + Express API. Node.js 22.12+ and npm are required. No database or credentials are required (Mongoose is installed but unused).

From `server`, run `npm ci`, copy `.env.example` to `.env` if changing the port, then `npm start`. From `client` in a second terminal, run `npm ci` and `npm run dev`. Open the Vite URL, normally http://localhost:5173. Enter a name and send it. API defaults to http://localhost:5000; `client/.env.example` shows the optional override.

`GET /api/health` returns `{ "status": "ok", "service": "simple-fullstack-api" }`. `POST /hello` accepts JSON `{ "name": "Example" }`, validates 1–100 characters, and returns a greeting. A failed request displays a retry message and preserves the entered name.

Run `npm test` from `server`: it starts an ephemeral HTTP server and exercises health plus the same client API helper used by React. It sends no external requests. Run `npm run build` from `client` to verify production compilation.
