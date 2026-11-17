// Private access to the experimental independent engine (shadow mode).
// Raw engine forecasts, their model values and per-day verification records are not public until
// verification supports publication. Authorised callers send "Authorization: Bearer <token>", where the
// token is the Worker secret ENGINE_API_TOKEN (set in Cloudflare, never in the repository).
// - No secret configured, a short secret, a missing or wrong header: refused. Fails closed.
// - The token is never accepted in the URL, never echoed, and the response never says whether a secret exists.
// - Comparison is constant-time over SHA-256 digests.
export const MIN_TOKEN_LENGTH=32;
export const RESTRICTED_PATHS=Object.freeze(['/api/engine','/api/engine/matched','/api/engine/day','/api/engine/issue']);
const enc=new TextEncoder();
async function digest(s){return new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(String(s))));}
export async function sameSecret(a,b){
 const x=await digest(a),y=await digest(b);
 let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];
 return d===0;
}
export async function engineAuthorised(request,env){
 const secret=env?.ENGINE_API_TOKEN;
 if(typeof secret!=='string'||secret.length<MIN_TOKEN_LENGTH)return false;
 const m=/^Bearer\s+(\S+)\s*$/i.exec(request.headers.get('authorization')||'');
 if(!m)return false;
 return sameSecret(m[1],secret);
}
export function restrictedResponse(){
 return new Response(JSON.stringify({status:'restricted',
  note:'Experimental independent-engine forecasts are private until verification supports publication. Aggregate verification coverage is public at /api/engine/skill.'}),
  {status:401,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',
   'access-control-allow-origin':'*','www-authenticate':'Bearer realm="independent-engine"'}});
}
