import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publishOnce, withRetry, type PublishDeps, type PublishRecord } from './yayin-akisi.js';

/** In-memory record and fake Instagram. `claim` is atomic like the real SQL: only processing → publishing. */
function setup(start: Partial<PublishRecord> = {}, options: { publishError?: Error; saveFailures?: number; postId?: string | undefined } = {}) {
  const record: PublishRecord & { error?: string } = { id: 'aaaaaaaa-0000-0000-0000-000000000000', status: 'processing', platform_post_id: null, container_id: 'c1', ...start };
  const seen = { publishCalls: 0, saveCalls: 0, warnings: [] as string[] };
  let saveFailures = options.saveFailures ?? 0;
  const d: PublishDeps = {
    claim: async () => {
      if (record.status !== 'processing' || record.platform_post_id) return false;
      record.status = 'publishing';
      return true;
    },
    publishContainer: async () => {
      seen.publishCalls++;
      await new Promise((r) => setTimeout(r, 5)); // let parallel jobs interleave
      if (options.publishError) throw options.publishError;
      return { postId: 'postId' in options ? options.postId : 'IG123' };
    },
    savePublished: async (_id, postId) => {
      seen.saveCalls++;
      if (saveFailures-- > 0) throw new Error('db down');
      record.platform_post_id = postId;
      record.status = 'published';
    },
    markUnclear: async (_id, reason) => {
      if (record.platform_post_id || record.status === 'needs_check') return false;
      record.status = 'needs_check';
      record.error = reason;
      return true;
    },
    warn: async (m) => void seen.warnings.push(m),
    wait: async () => {},
  };
  return { record, d, seen };
}

test('normal publish: called once, saved as published', async () => {
  const { record, d, seen } = setup();
  assert.equal(await publishOnce(record, d), 'published');
  assert.equal(seen.publishCalls, 1);
  assert.equal(record.status, 'published');
  assert.equal(record.platform_post_id, 'IG123');
  assert.deepEqual(seen.warnings, []);
});

test('saving fails: three attempts, post id in the warning, no second publish on rerun', async () => {
  const { record, d, seen } = setup({}, { saveFailures: 99 });
  assert.equal(await publishOnce(record, d), 'published');
  assert.equal(seen.saveCalls, 3);
  assert.match(seen.warnings[0]!, /postId=IG123/);
  assert.equal(await publishOnce({ ...record, status: 'publishing' }, d), 'unclear');
  assert.equal(seen.publishCalls, 1);
});

test('saving works on the second attempt: no warning', async () => {
  const { record, d, seen } = setup({}, { saveFailures: 1 });
  await publishOnce(record, d);
  assert.equal(seen.saveCalls, 2);
  assert.equal(record.status, 'published');
  assert.deepEqual(seen.warnings, []);
});

test('parallel jobs: only one publishes', async () => {
  const { record, d, seen } = setup();
  const read = [{ ...record }, { ...record }, { ...record }]; // all read the row before the claim
  const outcomes = await Promise.all(read.map((r) => publishOnce(r, d)));
  assert.equal(seen.publishCalls, 1);
  assert.deepEqual([...outcomes].sort(), ['claimed-elsewhere', 'claimed-elsewhere', 'published']);
});

test('rerun while publishing: needs_check, no publish, one warning', async () => {
  const { record, d, seen } = setup({ status: 'publishing' });
  assert.equal(await publishOnce(record, d), 'unclear');
  assert.equal(await publishOnce(record, d), 'unclear');
  assert.equal(record.status, 'needs_check');
  assert.equal(seen.publishCalls, 0);
  assert.equal(seen.warnings.length, 1);
  assert.match(seen.warnings[0]!, /--resolve aaaaaaaa/);
});

test('publish throws: not retried, needs_check', async () => {
  const { record, d, seen } = setup({}, { publishError: new Error('network') });
  assert.equal(await publishOnce(record, d), 'unclear');
  assert.equal(await publishOnce(record, d), 'unclear');
  assert.equal(seen.publishCalls, 1);
  assert.equal(seen.warnings.length, 1);
});

test('no post id counts as unclear', async () => {
  const { record, d } = setup({}, { postId: undefined });
  assert.equal(await publishOnce(record, d), 'unclear');
  assert.equal(record.status, 'needs_check');
});

test('already published: nothing happens', async () => {
  const { record, d, seen } = setup({ platform_post_id: 'X', status: 'published' });
  assert.equal(await publishOnce(record, d), 'already-published');
  assert.equal(seen.publishCalls, 0);
});

test('withRetry: tries n times and throws the last error', async () => {
  let n = 0;
  await assert.rejects(() => withRetry(async () => { n++; throw new Error('x'); }, async () => {}), /x/);
  assert.equal(n, 3);
});
