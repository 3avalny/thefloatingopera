// Closed preview only. Inject an authorised transactional mailer and the
// configured owner address on the server. No demo codes or automatic delivery.
import {createHash,randomBytes} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest('hex');
const token=()=>randomBytes(32).toString('hex');
const lifetime=7*86400;
const cookie=(name,value,seconds)=>'__Host-'+name+'='+value+'; Secure; Path=/; HttpOnly; SameSite=Lax; Max-Age='+seconds;
const readCookie=(r,name)=>r.headers.get('Cookie')?.split(/;\s*/).find(x=>x.startsWith('__Host-'+name+'='))?.split('=')[1]||'';
const result=(status,cookies=[])=>{
 const headers=new Headers({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});
 for(const c of cookies)headers.append('Set-Cookie',c);
 return new Response(null,{status,headers});
};
const normal=s=>typeof s==='string'?s.trim().toLowerCase():'';
export function makeLogin({sql,origin,owner,deliver,now=Date.now}) {
 if(new URL(origin).origin!==origin||!origin.startsWith('https://'))throw Error('Expected HTTPS origin');
 const exec=(s,...args)=>sql.exec(s,...args);
 const one=(s,...args)=>exec(s,...args).toArray()[0];
 exec('CREATE TABLE IF NOT EXISTS search_links_v1 (id TEXT PRIMARY KEY, browser TEXT, principal TEXT, expiry INTEGER)');
 exec('CREATE TABLE IF NOT EXISTS search_sessions_v1 (id TEXT PRIMARY KEY, principal TEXT, expiry INTEGER)');
 exec('CREATE TABLE IF NOT EXISTS search_limits_v1 (id TEXT PRIMARY KEY, expiry INTEGER, attempts INTEGER)');
 function allow(key,time,limit,ms){
  const n=one('INSERT INTO search_limits_v1 VALUES(?,?,1) ON CONFLICT(id) DO UPDATE SET attempts=attempts+1 RETURNING attempts',digest(key),time+ms);
  return n.attempts<=limit;
 }
 function resolve(request){
  if(new URL(request.url).origin!==origin)return null;
  const id=readCookie(request,'opera-search');
  if(!id||!owner)return null;
  const row=one('SELECT principal,expiry FROM search_sessions_v1 WHERE id=? AND expiry>?',digest(id),now());
  if(!row||row.principal!==digest(normal(owner)))return null;
  return {who:'viewer',searchAccess:'owner',principal:row.principal,until:row.expiry};
 }
 async function handle(request){
  const url=new URL(request.url);
  if(request.method!=='POST')return result(405);
  if(url.origin!==origin||request.headers.get('Origin')!==origin)return result(403);
  if(request.headers.get('Content-Type')!=='application/json')return result(415);
  if(Number(request.headers.get('Content-Length'))>2048)return result(413);
  let data;
  try{const text=await request.text();if(text.length>2048)return result(413);data=JSON.parse(text)}catch{return result(400)}
  const time=now();
  for(const table of ['search_links_v1','search_sessions_v1','search_limits_v1'])exec('DELETE FROM '+table+' WHERE expiry<=?',time);
  const sid=digest(readCookie(request,'opera-search'));
  if(url.pathname==='/en/search/logout'){
   exec('DELETE FROM search_sessions_v1 WHERE id=?',sid);
   return result(204,[cookie('opera-search','',0),cookie('opera-request','',0)]);
  }
  if(!owner||!normal(owner))return result(503);
  const principal=digest(normal(owner));
  if(url.pathname==='/en/search/request'){
   if(typeof deliver!=='function')return result(503);
   const email=normal(data?.email);
   if(email.length>254||!/^\S+@[^@\s]+\.\S+$/.test(email)||/[\r\n]/.test(email))return result(400);
   const ip=request.headers.get('CF-Connecting-IP')||'local';
   if(!allow('ip:'+ip,time,10,600000)||!allow('address:'+email,time,3,600000))return result(429);
   const browser=token(),key=token();
   if(email===normal(owner)){
    const id=digest(key);
    exec('INSERT INTO search_links_v1 VALUES(?,?,?,?)',id,digest(browser),principal,time+600000);
    try{
     await deliver({to:owner,url:origin+'/en/search#confirm='+key});
    }catch{
     exec('DELETE FROM search_links_v1 WHERE id=?',id);
     return result(503);
    }
   }
   return result(202,[cookie('opera-request',browser,600)]);
  }
  if(url.pathname==='/en/search/confirm'){
   const browser=readCookie(request,'opera-request');
   if(!browser||typeof data?.key!=='string'||!(/^[a-f0-9]{64}$/).test(data.key))return result(401);
   const row=one('DELETE FROM search_links_v1 WHERE id=? AND browser=? AND principal=? AND expiry>? RETURNING principal',digest(data.key),digest(browser),principal,time);
   if(!row)return result(401);
   const session=token();
   exec('DELETE FROM search_sessions_v1 WHERE id=?',sid);
   exec('INSERT INTO search_sessions_v1 VALUES(?,?,?)',digest(session),principal,time+lifetime*1000);
   return result(204,[cookie('opera-search',session,lifetime),cookie('opera-request','',0)]);
  }
  return result(404);
 }
 return {resolve,handle};
}
