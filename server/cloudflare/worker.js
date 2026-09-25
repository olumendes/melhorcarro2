export { SessionRoom } from './session_do';

// This worker forwards connect and publish requests to the Durable Object namespace 'SESSIONS'.
// Deployment notes:
// - Bind the Durable Object namespace in wrangler.toml as "SESSIONS" to this SessionRoom class.
// - Example wrangler bindings and routes are documented in the repo README (not included).

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && (parts[0] === 'connect' || parts[0] === 'publish')) {
      const sessionId = parts[1];
      if (!sessionId) return new Response('Missing session id', { status: 400 });

      // Route to Durable Object instance by name (sessionId)
      const id = env.SESSIONS.idFromName(sessionId);
      const obj = env.SESSIONS.get(id);

      // Forward the incoming request to the Durable Object instance
      return obj.fetch(request);
    }

    return new Response('OK', { status: 200 });
  }
};
