// The Severe tab's backtest context must match the committed backtest results exactly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BACKTEST_CLASSES, backtestContext, phraseFor } from '../backtest-context.js';

const results=JSON.parse(readFileSync(new URL('../backtest/results.json',import.meta.url),'utf8'));
test('static class counts equal the four-model backtest results (classes 2 and 3 pooled)',()=>{
 const r=results.ukmo.with_ukmo_by_class,c=BACKTEST_CLASSES.classes;
 assert.deepEqual(c[0],{days:r[0].days,thunder_days:r[0].observed});
 assert.deepEqual(c[1],{days:r[1].days,thunder_days:r[1].observed});
 assert.deepEqual(c[2],{days:r[2].days+r[3].days,thunder_days:r[2].observed+r[3].observed});
});
test('plain-English wording by class, with counts and caveat',()=>{
 assert.match(backtestContext(0,'2026-11-17').text,/fewer than 1 day in 100 \(1 of 150\)/);
 assert.match(backtestContext(1,'2026-11-17').text,/Some supportive ingredients.*about 1 day in 4 \(41 of 151\)/);
 const hi=backtestContext(3,'2026-11-17');
 assert.match(hi.text,/Elevated potential or higher.*about 5 days in 6 \(51 of 60\)/);
 assert.match(hi.caveat,/Not a probability forecast/);
 assert.equal(backtestContext(null,'2026-11-17'),null);
});
test('no comparison outside the tested October–March season',()=>{
 assert.equal(backtestContext(2,'2027-06-10').status,'outside_tested_season');
});
test('phrases cover the whole range',()=>{
 for(let f=0;f<=1;f+=0.01)assert.ok(phraseFor(f));
});
