export class SessionRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    // active sockets (in-memory). Durability across restarts is not required for connections.
    this.sockets = [];
  }

  async fetch(request) {
    const url = new URL(request.url);
    const pathname = url.pathname || '/';

    if (pathname.startsWith('/connect/')) {
      // WebSocket upgrade
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      // Accept the server side and register
      server.accept();
      server.addEventListener('message', (evt) => {
        // echo back or handle commands from client if needed
        try {
          // no-op
        } catch (e) {}
      });

      server.addEventListener('close', () => {
        try {
          this.sockets = this.sockets.filter(s => s !== server);
        } catch (e) {}
      });

      // store socket
      this.sockets.push(server);

      return new Response(null, { status: 101, webSocket: client });
    }

    if (pathname.startsWith('/publish/')) {
      if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
      try {
        const body = await request.json();
        await this.broadcast(body);
        return new Response(JSON.stringify({ ok: true }));
      } catch (e) {
        return new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 500 });
      }
    }

    return new Response('Not Found', { status: 404 });
  }

  async broadcast(msg) {
    const str = typeof msg === 'string' ? msg : JSON.stringify(msg);
    // copy list to avoid mutation during iteration
    const sockets = Array.from(this.sockets);
    for (const s of sockets) {
      try {
        s.send(str);
      } catch (e) {
        try { s.close(); } catch (er) {}
        this.sockets = this.sockets.filter(x => x !== s);
      }
    }
  }
}
