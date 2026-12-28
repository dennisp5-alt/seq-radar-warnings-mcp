import test from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../tools/e2e/classify-failures.mjs';

test('classify: a page-load timeout is infrastructure, a check FAIL line is application, both can be present', () => {
 assert.deepEqual(classify("page.goto: Timeout 30000ms exceeded.\n  name: 'TimeoutError'"), { infrastructure: ['network or page-load timeout'], application: [] });
 assert.deepEqual(classify('FAIL map has today (2026-12-27)'), { infrastructure: [], application: ['FAIL map has today (2026-12-27)'] });
 const both = classify('FAIL storm map built from all three models (status rate_limited)\nFAIL Now screen wording differs');
 assert.deepEqual(both.infrastructure, ['upstream provider rate limit']);
 assert.deepEqual(both.application, ['FAIL Now screen wording differs'], 'a FAIL caused by a rate limit is not counted as an application failure');
});
