const BLOCKED_PATHS = new Set([
  '/DESIGN.md',
  '/wrangler.jsonc',
  '/wrangler.worker.jsonc'
]);

const isBlockedPath = (pathname) => {
  if (BLOCKED_PATHS.has(pathname)) return true;
  if (pathname.startsWith('/tests/') || pathname === '/tests') return true;
  if (pathname.split('/').some((segment) => segment.startsWith('.'))) return true;
  return false;
};

export async function onRequest(context) {
  const { request, next, env } = context;
  const url = new URL(request.url);

  if (isBlockedPath(url.pathname)) {
    return new Response('Not found', { status: 404 });
  }

  if (url.hostname === 'github.heavener.co' && (url.pathname === '/' || url.pathname === '/index.html')) {
    const githubUrl = new URL('/github/', request.url);
    const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
    return env.ASSETS.fetch(new Request(githubUrl, { method, headers: request.headers }));
  }

  return next();
}
