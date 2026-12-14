import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSource } from '../monitor/monitor.mjs';
const src = { id: 's', feed: 'https://example.test/feed' };
const feed = items => `<rss><channel>${items.map(i => `<item><title>${i}</title><link>https://e/${i}</link></item>`).join('')}</channel></rss>`;
const fake = (status, body, headers = {}) => async (_u, opts) => { fake.last = opts; return { status, ok: status >= 200 && status < 300, text: async () => body, headers: { get: k => headers[k] ?? null } }; };

test('first check creates a baseline, not a change', async () => {
  const r = await checkSource(src, {}, fake(200, feed(['1.0']), { etag: 'E1' }));
  assert.equal(r.check.result, 'baseline'); assert.equal(r.change, null); assert.equal(r.state.etag, 'E1'); assert.ok(r.state.hash);
});
test('unchanged content is detected as unchanged', async () => {
  const a = await checkSource(src, {}, fake(200, feed(['1.0'])));
  const b = await checkSource(src, a.state, fake(200, feed(['1.0'])));
  assert.equal(b.check.result, 'unchanged'); assert.equal(b.change, null);
});
test('new item produces a change record with diff and keeps previous hash', async () => {
  const a = await checkSource(src, {}, fake(200, feed(['1.0'])));
  const b = await checkSource(src, a.state, fake(200, feed(['1.1', '1.0'])));
  assert.equal(b.check.result, 'changed'); assert.equal(b.change.added[0].title, '1.1');
  assert.equal(b.change.previousHash, a.state.hash); assert.equal(b.change.review, 'pending');
});
test('conditional request headers are sent and 304 is handled', async () => {
  const f = fake(304, '');
  const r = await checkSource(src, { etag: 'E1', lastModified: 'Mon', hash: 'h' }, f);
  assert.equal(fake.last.headers['if-none-match'], 'E1'); assert.equal(r.check.result, 'not-modified'); assert.equal(r.state.hash, 'h');
});
test('HTTP errors and empty feeds are recorded as errors, previous content kept', async () => {
  const r = await checkSource(src, { hash: 'h', lastSuccess: 'x' }, fake(503, ''));
  assert.equal(r.check.result, 'error'); assert.equal(r.state.lastError, 'HTTP 503'); assert.equal(r.state.hash, 'h'); assert.equal(r.state.lastSuccess, 'x');
  const e = await checkSource(src, {}, fake(200, '<rss></rss>'));
  assert.equal(e.check.result, 'error');
});
