// A D1-compatible wrapper over node:sqlite, so archive code runs against a real SQLite database in tests.
import { DatabaseSync } from 'node:sqlite';
export function d1(){
 const db=new DatabaseSync(':memory:');
 const stmt=(sql,args=[])=>({sql,args,
  bind(...a){return stmt(sql,a);},
  async run(){const r=db.prepare(sql).run(...args.map(v=>v===undefined?null:v));return {meta:{changes:r.changes}};},
  async all(){return {results:db.prepare(sql).all(...args.map(v=>v===undefined?null:v))};},
  async first(){return db.prepare(sql).get(...args.map(v=>v===undefined?null:v))??null;}});
 return {raw:db,prepare:sql=>stmt(sql),async batch(list){db.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}};
}
