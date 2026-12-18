#!/usr/bin/env node
/**
 * Unit tests for scripts/merged-branch-cleanup.mjs. The GitHub API is replaced
 * by a deterministic in-memory mock, so every run is offline and reproducible.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { createCleaner } from './merged-branch-cleanup.mjs';

const NOW = new Date('2026-10-01T12:00:00Z');
const WEEK_AGO = '2026-09-24T12:00:00Z';
const COMMIT_BEFORE_MERGE = '2026-08-01T10:00:00Z';
const COMMIT_AFTER_MERGE = '2026-09-30T12:00:00Z';
const PULLS = 'GET /repos/octo/demo/pulls?state=all&per_page=100&page=';
const BRANCHES = 'GET /repos/octo/demo/branches?protected=false&per_page=100&page=';

function merged(number = 10, ref = 'feat/old', sha = 'aaaa', merged_at = WEEK_AGO) {
  return {
    number,
    state: 'closed',
    merged_at,
    head: { ref, sha, repo: { full_name: 'octo/demo' } },
  };
}

function jsonResponse(body, status = 200) {
  const nullBody = status === 204 || status === 205 || status === 304;
  return new Response(nullBody ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

// handlers: { 'METHOD /pathname': [status, body] }. A request with no matching
// handler throws, so fetching something the test did not expect fails loudly.
function mockFetch(handlers) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const parsed = new URL(url);
    const query =
      parsed.pathname.endsWith('/branches') || parsed.pathname.endsWith('/pulls')
        ? parsed.search
        : '';
    const key = `${init.method ?? 'GET'} ${parsed.pathname}${query}`;
    const handler = handlers[key];
    if (!handler) throw new Error(`no mock handler for ${key}`);
    if (handler instanceof Error) throw handler;
    const [status, body] = handler;
    calls.push({ key, body: init.body ? JSON.parse(init.body) : undefined });
    return jsonResponse(body ?? {}, status);
  };
  fn.calls = calls;
  fn.has = (method, fragment) =>
    calls.some((call) => call.key.startsWith(`${method} `) && call.key.includes(fragment));
  fn.count = (method) => calls.filter((call) => call.key.startsWith(`${method} `)).length;
  return fn;
}

function defaultHandlers(overrides = {}) {
  return {
    'GET /repos/octo/demo': [200, { default_branch: 'main' }],
    [BRANCHES + 1]: [
      200,
      ['feat/old', 'feat/new', 'feat/other', 'fix/#123', 'main', 'feat/fork', 'feat/null-repo'].map(
        (name) => ({ name, protected: false }),
      ),
    ],
    [PULLS + 1]: [200, [merged(), merged(11, 'feat/new', 'bbbb', '2026-09-30T10:00:00Z')]],
    'GET /repos/octo/demo/git/ref/heads/feat/old': [200, { object: { sha: 'aaaa' } }],
    'GET /repos/octo/demo/commits/aaaa': [
      200,
      { commit: { committer: { date: COMMIT_BEFORE_MERGE } } },
    ],
    'DELETE /repos/octo/demo/git/refs/heads/feat/old': [204],
    'POST /repos/octo/demo/issues/10/comments': [201, {}],
    ...overrides,
  };
}

function makeCleaner(handlers, options = {}) {
  const fetchImpl = mockFetch(handlers);
  const cleaner = createCleaner({
    repo: 'octo/demo',
    token: 'example-token',
    fetchImpl,
    now: () => NOW,
    log: () => {},
    ...options,
  });
  return { cleaner, fetchImpl };
}

test('deletes inactive merged branches and comments on the PR', async () => {
  const { cleaner, fetchImpl } = makeCleaner(defaultHandlers());
  const summary = await cleaner.run();

  assert.equal(summary.scanned, 2);
  assert.deepEqual(summary.deleted, ['feat/old']);
  assert.deepEqual(summary.wouldDelete, []);
  assert.ok(fetchImpl.has('DELETE', '/git/refs/heads/feat/old'));
  const comment = fetchImpl.calls.find(
    (call) => call.key === 'POST /repos/octo/demo/issues/10/comments',
  );
  assert.ok(comment, 'expected an audit comment on PR #10');
  assert.match(comment.body.body, /feat\/old/);
  assert.ok(!fetchImpl.has('GET', '/pulls/11'), 'recently merged PR must not be inspected');
});

test('encodes issue branches for both lookup and deletion', async () => {
  const { cleaner } = makeCleaner(
    defaultHandlers({
      [PULLS + 1]: [200, [merged(10, 'fix/#123')]],
      'GET /repos/octo/demo/git/ref/heads/fix/%23123': [200, { object: { sha: 'aaaa' } }],
      'DELETE /repos/octo/demo/git/refs/heads/fix/%23123': [204],
    }),
  );
  assert.deepEqual((await cleaner.run()).deleted, ['fix/#123']);
});

test('keeps branches merged within the retention window', async () => {
  const handlers = defaultHandlers({
    [PULLS + 1]: [200, [merged(11, 'feat/old', 'aaaa', '2026-09-24T12:00:01Z')]],
  });
  const { cleaner, fetchImpl } = makeCleaner(handlers);
  const summary = await cleaner.run();

  assert.deepEqual(summary.deleted, []);
  assert.ok(!fetchImpl.has('GET', '/git/ref/'));
});

test('keeps branches with new commits pushed after the merge', async () => {
  const handlers = defaultHandlers({
    'GET /repos/octo/demo/git/ref/heads/feat/old': [200, { object: { sha: 'cccc' } }],
  });
  const { cleaner, fetchImpl } = makeCleaner(handlers);
  const summary = await cleaner.run();

  assert.deepEqual(summary.deleted, []);
  assert.ok(summary.skipped.some((entry) => entry.reason.includes('new commits')));
  assert.ok(!fetchImpl.has('DELETE', 'feat/old'));
});

test('keeps branches whose head commit postdates the merge', async () => {
  const handlers = defaultHandlers({
    'GET /repos/octo/demo/commits/aaaa': [
      200,
      { commit: { committer: { date: COMMIT_AFTER_MERGE } } },
    ],
  });
  const { cleaner } = makeCleaner(handlers);
  const summary = await cleaner.run();

  assert.deepEqual(summary.deleted, []);
  assert.ok(summary.skipped.some((entry) => entry.reason.includes('newer than the merge')));
});

test('never deletes the default branch', async () => {
  const handlers = defaultHandlers({
    [PULLS + 1]: [200, [merged(10, 'main')]],
  });
  const { cleaner, fetchImpl } = makeCleaner(handlers);
  const summary = await cleaner.run();

  assert.deepEqual(summary.deleted, []);
  assert.equal(fetchImpl.count('DELETE'), 0);
});

test('skips fork PRs and deleted head repositories', async () => {
  const handlers = defaultHandlers({
    [PULLS + 1]: [
      200,
      [
        { ...merged(), head: { ref: 'feat/fork', sha: 'aaaa', repo: { full_name: 'fork/demo' } } },
        { ...merged(12), head: { ref: 'feat/null-repo', sha: 'dddd', repo: null } },
      ],
    ],
  });
  const { cleaner, fetchImpl } = makeCleaner(handlers);
  const summary = await cleaner.run();

  assert.deepEqual(summary.deleted, []);
  assert.equal(summary.skipped.length, 2);
  assert.equal(fetchImpl.count('DELETE'), 0);
});

test('skips branches that are already deleted', async () => {
  const handlers = defaultHandlers({
    'GET /repos/octo/demo/git/ref/heads/feat/old': [404, { message: 'Not Found' }],
  });
  const { cleaner, fetchImpl } = makeCleaner(handlers);
  const summary = await cleaner.run();

  assert.deepEqual(summary.deleted, []);
  assert.ok(summary.skipped.some((entry) => entry.reason.includes('already deleted')));
  assert.ok(!fetchImpl.has('DELETE', 'feat/old'));
});

function twoBranchHandlers() {
  return defaultHandlers({
    [PULLS + 1]: [200, [merged(), merged(12, 'feat/other', 'eeee')]],
    'GET /repos/octo/demo/git/ref/heads/feat/other': [200, { object: { sha: 'eeee' } }],
    'GET /repos/octo/demo/commits/eeee': [
      200,
      { commit: { committer: { date: COMMIT_BEFORE_MERGE } } },
    ],
    'DELETE /repos/octo/demo/git/refs/heads/feat/other': [204],
    'POST /repos/octo/demo/issues/12/comments': [201, {}],
  });
}

test('continues after a forbidden comment and counts both deletions', async () => {
  const handlers = twoBranchHandlers();
  handlers['POST /repos/octo/demo/issues/10/comments'] = [403];
  const logs = [];
  const { cleaner, fetchImpl } = makeCleaner(handlers, { log: (line) => logs.push(line) });
  const summary = await cleaner.run();

  assert.deepEqual(summary.deleted, ['feat/old', 'feat/other']);
  assert.deepEqual(summary.failed, []);
  assert.equal(summary.commentFailures, 1);
  assert.ok(logs.some((line) => line.includes('PR #10') && line.includes('HTTP 403')));
  assert.ok(fetchImpl.has('POST', '/issues/12/comments'));
});

test('does not log raw comment transport errors', async () => {
  const handlers = defaultHandlers({
    'POST /repos/octo/demo/issues/10/comments': new TypeError('private details'),
  });
  const logs = [];
  const { cleaner } = makeCleaner(handlers, { log: (line) => logs.push(line) });
  const summary = await cleaner.run();

  assert.equal(summary.commentFailures, 1);
  assert.deepEqual(summary.deleted, ['feat/old']);
  assert.ok(!logs.some((line) => line.includes('private details')));
});

test('still propagates a forbidden delete', async () => {
  const { cleaner, fetchImpl } = makeCleaner(
    defaultHandlers({
      'DELETE /repos/octo/demo/git/refs/heads/feat/old': [403],
    }),
  );
  await assert.rejects(cleaner.run(), /403/);
  assert.equal(fetchImpl.count('POST'), 0);
});

test('continues after a refused delete and records the failure', async () => {
  const handlers = twoBranchHandlers();
  handlers['DELETE /repos/octo/demo/git/refs/heads/feat/old'] = [422, { message: 'protected' }];
  const { cleaner } = makeCleaner(handlers);
  const summary = await cleaner.run();

  assert.deepEqual(summary.deleted, ['feat/other']);
  assert.equal(summary.failed.length, 1);
  assert.equal(summary.failed[0].status, 422);
});

test('dry run lists targets without deleting or commenting', async () => {
  const { cleaner, fetchImpl } = makeCleaner(defaultHandlers(), { dryRun: true });
  const summary = await cleaner.run();

  assert.deepEqual(summary.wouldDelete, ['feat/old']);
  assert.deepEqual(summary.deleted, []);
  assert.equal(fetchImpl.count('DELETE'), 0);
  assert.equal(fetchImpl.count('POST'), 0);
});

test('fails fast on authentication errors', async () => {
  const handlers = defaultHandlers({
    'GET /repos/octo/demo': [401, { message: 'Bad credentials' }],
  });
  const { cleaner } = makeCleaner(handlers);

  await assert.rejects(cleaner.run(), /401/);
});

test('finds merges older than 30 days across branch and PR pages', async () => {
  const { cleaner } = makeCleaner(
    defaultHandlers({
      [BRANCHES + 1]: [200, Array.from({ length: 100 }, (_, i) => ({ name: 'other/' + i }))],
      [BRANCHES + 2]: [200, [{ name: 'feat/old', protected: false }]],
      [PULLS + 1]: [200, Array(100).fill({ ...merged(), merged_at: null })],
      [PULLS + 2]: [200, [merged(10, 'feat/old', 'aaaa', '2026-08-15T12:00:00Z')]],
    }),
  );
  assert.deepEqual((await cleaner.run()).deleted, ['feat/old']);
});

test('uses the latest merge of a reused branch regardless of PR order', async () => {
  const recent = merged(11, 'feat/old', 'aaaa', '2026-09-30T11:00:00Z');
  for (const pulls of [
    [merged(), recent],
    [recent, merged()],
  ]) {
    const { cleaner } = makeCleaner(defaultHandlers({ [PULLS + 1]: [200, pulls] }));
    assert.deepEqual((await cleaner.run()).deleted, []);
  }
});

test('protects both sides of open PRs even on later pages', async () => {
  for (const [head, base] of [
    ['feat/old', 'main'],
    ['other', 'feat/old'],
  ]) {
    const { cleaner } = makeCleaner(
      defaultHandlers({
        [PULLS + 1]: [200, Array(100).fill(merged())],
        [PULLS + 2]: [
          200,
          [{ ...merged(11, head), state: 'open', merged_at: null, base: { ref: base } }],
        ],
      }),
    );
    assert.deepEqual((await cleaner.run()).deleted, []);
  }
});

test('excludes protected branches', async () => {
  const { cleaner } = makeCleaner(
    defaultHandlers({ [BRANCHES + 1]: [200, [{ name: 'feat/old', protected: true }]] }),
  );
  assert.deepEqual((await cleaner.run()).deleted, []);
});

test('skips invalid merge timestamps', async () => {
  const { cleaner, fetchImpl } = makeCleaner(
    defaultHandlers({
      [PULLS + 1]: [200, [merged(10, 'feat/old', 'aaaa', 'invalid')]],
    }),
  );
  assert.deepEqual((await cleaner.run()).deleted, []);
  assert.equal(fetchImpl.count('DELETE'), 0);
});

test('does not delete anything when the next PR page fails', async () => {
  const { cleaner, fetchImpl } = makeCleaner(
    defaultHandlers({
      [PULLS + 1]: [200, Array(100).fill(merged())],
      [PULLS + 2]: [503],
    }),
  );
  await assert.rejects(cleaner.run(), /503/);
  assert.equal(fetchImpl.count('DELETE'), 0);
});
