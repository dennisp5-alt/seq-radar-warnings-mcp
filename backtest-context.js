// Plain-English context for a development class, from the Phase 8 backtest (docs/BACKTEST.md,
// backtest/results.json → ukmo.with_ukmo_by_class: the four-model engine the Worker now runs).
// Static numbers, checked against results.json by test/backtest-context.test.js. Not a probability
// forecast: it says how often thunder was reported on past days that got the same class.
export const BACKTEST_CLASSES=Object.freeze({
 source:'Phase 8 backtest: ECMWF, GFS, ICON and UKMO, 1 Oct–31 Mar 2024–25 and 2025–26 (361 days with observations)',
 observed:'thunder reported by the Toowoomba Wellcamp or Amberley airport (lightning within about 55 km), 05:00–midnight',
 // Classes 2 and 3 are pooled: class 3 had only 12 days.
 classes:Object.freeze({0:{days:150,thunder_days:1},1:{days:151,thunder_days:41},2:{days:60,thunder_days:51}}),
 months:Object.freeze([10,11,12,1,2,3])
});
const PHRASE=[[0.01,'fewer than 1 day in 100'],[0.02,'fewer than 1 day in 50'],[0.04,'about 1 day in 30'],[0.08,'about 1 day in 20'],[0.15,'about 1 day in 10'],[0.22,'about 1 day in 5'],[0.3,'about 1 day in 4'],
 [0.4,'about 1 day in 3'],[0.6,'about half the days'],[0.75,'about 2 days in 3'],[0.9,'about 5 days in 6'],[1.01,'nearly every day']];
export function phraseFor(f){return PHRASE.find(([lim])=>f<lim)[1];}
const NAME={0:'Limited evidence',1:'Some supportive ingredients',2:'Elevated potential or higher'};

// level: the day's development class (0–3) or null. dateAest 'YYYY-MM-DD' (season check).
export function backtestContext(level,dateAest){
 if(level===null||level===undefined)return null;
 const month=Number(String(dateAest||'').slice(5,7));
 if(month&&!BACKTEST_CLASSES.months.includes(month))
  return {status:'outside_tested_season',text:'The backtest covered October to March only, so there is no comparison for this month.'};
 const k=Math.min(2,Math.max(0,level)),c=BACKTEST_CLASSES.classes[k],f=c.thunder_days/c.days;
 return {status:'ok',class_group:NAME[k],days:c.days,thunder_days:c.thunder_days,
  text:`On past storm-season days rated “${NAME[k]}”, thunder was reported near Wellcamp or Amberley airport on ${phraseFor(f)} (${c.thunder_days} of ${c.days}).`,
  caveat:'Backtest using model data close to analysis time, so real forecasts will do somewhat worse. It measures thunder at two airports, not severe hail, wind or flooding. Not a probability forecast.',
  source:BACKTEST_CLASSES.source};
}
