// Unavailable or stale warning data must never be shown as "No warning issued".
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildView } from '../src/view.js';
import { homePage } from '../src/render.js';
import * as F from './fixtures/synthetic.js';
const NOW = F.NOW;
const text = (h) => h.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const page = (snap) => text(homePage(buildView(snap, { nowMs: NOW }), [], { nowMs: NOW }));

test('a recent successful check with no warnings says "No warning issued" with its time', () => {
  const t = page(F.snapshot());
  assert.match(t, /No warning issued for Toowoomba/); assert.match(t, /Checked .*3:38 pm AEST/);
});
test('a failed warning feed says it is unavailable, never "No warning issued"', () => {
  for (const w of [F.warnings({ ok: false }), null, undefined, { status: 'unavailable_not_all_clear', feed_ok: false, warnings: [] }]) {
    const t = page(F.snapshot({ warnings: w }));
    assert.match(t, /Warning feed unavailable/); assert.doesNotMatch(t, /No warning issued/);
  }
});
test('an old check, a missing check time, or a stale fallback snapshot is "not current", never "No warning issued"', () => {
  const old = { ...F.warnings(), checked_utc: new Date(NOW - 45 * 60000).toISOString() };
  const noTime = { ...F.warnings(), checked_utc: null };
  for (const snap of [F.snapshot({ warnings: old }), F.snapshot({ warnings: noTime }), { ...F.snapshot(), cache: 'stale', stale_age_min: 200, stale_reason: 'engine: timed out' }]) {
    const t = page(snap);
    assert.match(t, /Warning status not current/); assert.match(t, /not an all-clear/); assert.doesNotMatch(t, /No warning issued/);
  }
});
test('local warnings in the data are still shown even if the check is old', () => {
  const old = { ...F.warnings({ local: ['Severe Thunderstorm Warning'] }), checked_utc: new Date(NOW - 45 * 60000).toISOString() };
  assert.match(page(F.snapshot({ warnings: old })), /Warning for Toowoomba/);
});
