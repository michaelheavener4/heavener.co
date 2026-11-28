import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/_middleware.js';

test('middleware blocks internal repo files with 404', async () => {
  const blocked = ['/DESIGN.md', '/wrangler.jsonc', '/wrangler.worker.jsonc', '/.gitignore', '/.dev.vars', '/tests/github.test.mjs'];
  for (const path of blocked) {
    const res = await onRequest({
      request: new Request(`https://heavener.co${path}`),
      next: () => new Response('should not reach'),
      env: { ASSETS: { fetch: () => new Response('should not reach') } }
    });
    assert.equal(res.status, 404, `Expected 404 for ${path}`);
  }
});

test('middleware rewrites github.heavener.co root and /index.html to /github/', async () => {
  for (const path of ['/', '/index.html']) {
    let fetchedUrl = null;
    let fetchedMethod = null;
    const res = await onRequest({
      request: new Request(`https://github.heavener.co${path}`, { method: 'GET' }),
      next: () => new Response('next'),
      env: {
        ASSETS: {
          fetch: async (req) => {
            fetchedUrl = req.url;
            fetchedMethod = req.method;
            return new Response('github page', { status: 200 });
          }
        }
      }
    });
    assert.equal(res.status, 200);
    assert.equal(fetchedUrl, 'https://github.heavener.co/github/');
    assert.equal(fetchedMethod, 'GET');
  }
});

test('middleware passes normal routes through to next()', async () => {
  const res = await onRequest({
    request: new Request('https://heavener.co/'),
    next: () => new Response('home', { status: 200 }),
    env: { ASSETS: { fetch: () => new Response('unexpected') } }
  });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'home');
});
