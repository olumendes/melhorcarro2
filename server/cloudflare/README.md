This folder contains a small Cloudflare Worker + Durable Object pair used to proxy realtime scraping events from the backend to the client.

Files
- worker.js  — HTTP entrypoint that routes /connect/:sessionId and /publish/:sessionId to the Durable Object.
- session_do.js — Durable Object class (SessionRoom) that keeps active WebSocket connections and broadcasts messages.

Goal
- Backend (your Express server) will POST scraping events to the Worker at /publish/:sessionId.
- Clients connect via WebSocket to /connect/:sessionId and receive realtime events.

Quick deploy (workers.dev)
1) Install wrangler (the Cloudflare CLI):
   npm install -g wrangler

2) Login or set an API token:
   - Recommended: wrangler login
   - Or create an API token in your Cloudflare dashboard with "Account - Workers - Edit" permissions and set it in your shell:
     export CF_API_TOKEN=...

3) From the repository root run:
   wrangler publish

   After publish wrangler prints a URL like: https://melhorcarro-sessions.your-workers-subdomain.workers.dev

4) Set server environment variable CF_WORKER_PUBLISH_URL to the worker base URL. Example:
   CF_WORKER_PUBLISH_URL="https://melhorcarro-sessions.your-workers-subdomain.workers.dev"

   How to set locally:
   - macOS / Linux: export CF_WORKER_PUBLISH_URL="https://..."
   - Windows (PowerShell): $env:CF_WORKER_PUBLISH_URL = "https://..."

How it works
- When you call POST /api/scraping?worker=1 the server spawns the Python scraper in background and responds immediately with { sessionId, publishUrl, connectUrl }.
- The server will stream parser lines and POST small JSON messages to ${publishUrl}/publish/${sessionId} which the Durable Object forwards to any connected clients.
- Clients should open a WebSocket to ${connectUrl} (wss://.../connect/${sessionId}) and listen for messages. Each message is a JSON object with { event, data } where event is one of: item, excel_saved, done, log, error, process_exit.

Local testing notes
- wrangler dev supports local testing but Durable Objects behave differently. For best parity, deploy to workers.dev.
- If you want to debug locally without Cloudflare, skip worker mode and use SSE streaming: call POST /api/scraping?stream=1 and read the SSE stream.

Security & limits
- Cloudflare Workers have CPU and execution limits; we only use them as a lightweight message hub (they won't run the scraping work). The Python scraping runs on your server.
- Ensure you protect the publish endpoint (for example implement a simple secret token) if you expose it publicly. The current implementation expects your server to call publish and does not implement auth.

If you want, I can:
- add a small wrapper script to set CF_WORKER_PUBLISH_URL automatically after deployment,
- or create an example frontend connecting to the WebSocket and rendering incremental results.
