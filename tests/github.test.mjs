import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activityDetail,
  onRequestGet,
  onRequestOptions,
  privateProjectView,
  resolveCorsOrigin
} from '../functions/api/github.js';

test('privateProjectView enforces privacy boundary and aligns label with status', () => {
  const now = Date.parse('2026-11-28T00:00:00Z');
  const active = privateProjectView({
    id: 12345,
    name: 'secret-tool',
    full_name: 'michaelheavener4/secret-tool',
    html_url: 'https://github.com/michaelheavener4/secret-tool',
    default_branch: 'main',
    description: 'Internal automation',
    language: 'Python',
    pushed_at: '2026-11-20T00:00:00Z',
    updated_at: '2026-11-20T00:00:00Z'
  }, now);

  assert.equal(active.status, 'active');
  assert.equal(active.label, 'PRIVATE · ACTIVE');
  assert.equal('html_url' in active, false);
  assert.equal('id' in active, false);
  assert.equal('full_name' in active, false);
  assert.equal('default_branch' in active, false);

  const maintained = privateProjectView({
    name: 'older-tool',
    pushed_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z'
  }, now);

  assert.equal(maintained.status, 'maintained');
  assert.equal(maintained.label, 'PRIVATE · MAINTAINED');
  assert.equal(maintained.description, 'Private software project.');
});

test('activityDetail formats IssueCommentEvent cleanly with and without issue number', () => {
  assert.equal(
    activityDetail({ type: 'IssueCommentEvent', payload: { issue: { number: 42 } } }),
    'commented on issue #42'
  );
  assert.equal(
    activityDetail({ type: 'IssueCommentEvent', payload: {} }),
    'commented on issue'
  );
});

test('resolveCorsOrigin allows heavener.co origins and localhost only', () => {
  const req = (origin) => new Request('https://heavener.co/api/github', {
    headers: origin ? { Origin: origin } : {}
  });
  assert.equal(resolveCorsOrigin(req('https://github.heavener.co')), 'https://github.heavener.co');
  assert.equal(resolveCorsOrigin(req('http://localhost:8788')), 'http://localhost:8788');
  assert.equal(resolveCorsOrigin(req('https://evil.example')), 'https://heavener.co');
  assert.equal(resolveCorsOrigin(req(null)), 'https://heavener.co');
});

test('onRequestGet calls /users/:username/events for authenticated private activity and sets cache headers', async () => {
  const requestedUrls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    requestedUrls.push(String(url));
    if (String(url).endsWith('/users/michaelheavener4')) {
      return new Response(JSON.stringify({ login: 'michaelheavener4', name: 'Michael', followers: 1 }), { status: 200 });
    }
    if (String(url).includes('/user/repos')) {
      return new Response(JSON.stringify([
        {
          name: 'priv-repo',
          full_name: 'michaelheavener4/priv-repo',
          private: true,
          fork: false,
          owner: { login: 'michaelheavener4' },
          pushed_at: '2026-11-27T00:00:00Z'
        }
      ]), { status: 200 });
    }
    if (String(url).includes('/events/public')) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (String(url).includes('/users/michaelheavener4/events?per_page=50')) {
      return new Response(JSON.stringify([
        {
          type: 'PushEvent',
          repo: { name: 'michaelheavener4/priv-repo' },
          created_at: '2026-11-27T12:00:00Z'
        }
      ]), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  };

  try {
    const request = new Request('https://github.heavener.co/api/github', {
      headers: { Origin: 'https://github.heavener.co' }
    });
    const res = await onRequestGet({ request, env: { GITHUB_TOKEN: 'test-token' } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://github.heavener.co');
    assert.match(res.headers.get('Cache-Control'), /s-maxage=60/);
    assert.ok(requestedUrls.some((u) => u.includes('/users/michaelheavener4/events?per_page=50')));
    assert.ok(!requestedUrls.some((u) => u.includes('/user/events')));

    const body = await res.json();
    assert.equal(body.private_projects.length, 1);
    assert.equal(body.activity[0].detail, 'code updated');
    assert.equal(body.activity[0].private, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('onRequestGet does not leak upstream error bodies on 502', async () => {
  const origFetch = globalThis.fetch;
  const origError = console.error;
  console.error = () => {};
  globalThis.fetch = async () => new Response('sensitive upstream stack or token info', { status: 403 });

  try {
    const request = new Request('https://heavener.co/api/github');
    const res = await onRequestGet({ request, env: {} });
    assert.equal(res.status, 502);
    const body = await res.json();
    assert.deepEqual(body, { error: 'GitHub API unavailable' });
  } finally {
    globalThis.fetch = origFetch;
    console.error = origError;
  }
});

test('onRequestOptions returns 204 with scoped CORS headers', () => {
  const res = onRequestOptions({
    request: new Request('https://heavener.co/api/github', {
      headers: { Origin: 'https://heavener.co' }
    })
  });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://heavener.co');
  assert.equal(res.headers.get('Vary'), 'Origin');
});
