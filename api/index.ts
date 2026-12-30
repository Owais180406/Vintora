import app from '../server.ts';

/**
 * Vercel Serverless Function entrypoint for `/api/*` requests.
 *
 * Vercel routes `/api/(.*)` here when deployed directly on Vercel without a
 * separate backend host. For long-running WebSockets, in-memory rate limits, or
 * lowest latency, prefer deploying the persistent Docker container via Cloud Run,
 * Render (`render.yaml`), or Railway (`railway.json`).
 */
export default app;
