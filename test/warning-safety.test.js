// Warning safety (consolidation directive, 31 Dec 2026, priority A): a real Bureau CAP message re-issued with a CAP
// status of Test, Exercise or System must never become a live warning, must stay listed (never hidden) and must never
// be counted as an active local or regional warning. The existing states keep their meanings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { XMLParser } from 'fast-xml-parser';
import { parseWarnings } from '../feeds.js';
import { classifyWarnings } from '../localwarnings.js';

const realParser=Object.keys(new XMLParser().parse('<a>1</a>')).length>0;
const opt={skip:!realParser&&'fast-xml-parser not installed here (CI installs it)'};
const xml=readFileSync(new URL('./fixtures/cap/bom-stw-district-update-20261115T1121Z.xml',import.meta.url),'utf8');
const AT=Date.parse('2026-11-15T11:30:00Z');

function asStatus(status){ return xml.replace(/<status>[^<]*<\/status>/,`<status>${status}</status>`); }

test('real CAP: the Actual message is a live warning (control)',opt,()=>{
 const ws=classifyWarnings(parseWarnings(asStatus('Actual'),'bom-cap',AT),'toowoomba');
 assert.ok(ws.some(w=>w.active===true),'the unmodified message has an active entry');
 assert.ok(ws.every(w=>w.validity!=='test_or_exercise_not_live'));
});

for(const status of ['Test','Exercise','System']){
 test(`real CAP: a ${status} message is never a live warning, but stays listed`,opt,()=>{
  const parsed=parseWarnings(asStatus(status),'bom-cap',AT);
  assert.ok(parsed.length>0,'the entry is still listed, not dropped');
  const ws=classifyWarnings(parsed,'toowoomba');
  for(const w of ws){
   assert.equal(w.validity,'test_or_exercise_not_live');
   assert.equal(w.active,false);
  }
 });
}

test('a missing or unreadable warning feed is never an all-clear',()=>{
 // The parser returns nothing for an empty document; the endpoint reports the feed state separately (status, feed_ok,
 // errors), and the app shows "No warning has been verified as absent" rather than an all-clear.
 assert.deepEqual(parseWarnings('', 'bom-cap', AT), []);
 const src=readFileSync(new URL('../localwarnings.js',import.meta.url),'utf8');
 assert.match(src,/feed_ok:!String\(raw\.status\)\.startsWith\('unavailable'\)/);
});
