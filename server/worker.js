import { httpServerHandler } from 'cloudflare:node';

let handler;
async function loadApi() {
  // Imported on first request: rate limiters start timers, which Workers forbid at global scope.
  const { app } = await import('./index.js');
  app.listen(8080);
  return httpServerHandler({ port: 8080 });
}

export default {
  async fetch(request, env, ctx) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    handler ??= await loadApi();
    // Rate limits key on this address, so never trust the client's own value.
    const headers = new Headers(request.headers);
    headers.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') || '127.0.0.1');
    return handler.fetch(new Request(request, { headers }), env, ctx);
  }
};
