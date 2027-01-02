import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLogin} from '../worker/login.mjs';
const origin='https://example.test',owner='owner@example.test';
function setup(enabled=true){
 const db=new DatabaseSync(':memory:');
 const sql={exec(statement,...args){const rows=db.prepare(statement).all(...args);return {toArray:()=>rows}}};
 const box=[];let time=Date.now();
 const auth=makeLogin({sql,origin,owner,deliver:enabled?async msg=>box.push(msg):null,now:()=>time});
 const request=(route,body={},cookie='',from=origin)=>new Request(origin+'/en/search/'+route,{method:'POST',headers:{'Content-Type':'application/json',Origin:from,Cookie:cookie},body:JSON.stringify(body)});
 const send=(...args)=>auth.handle(request(...args));
 const resolve=c=>auth.resolve(request('profile',{},c));
 return {box,send,resolve,advance:ms=>time+=ms};
}
const cookie=r=>r.headers.get('set-cookie').split(';')[0];
test('email alone never opens a session, confirmation is browser-bound and consumed once',async()=>{
 const {send,box,resolve}=setup();
 assert.equal((await send('request',{email:'other@example.test'})).status,202);
 assert.equal(box.length,0);
 const r=await send('request',{email:owner}),browser=cookie(r);
 assert.equal(resolve(browser),null);
 const key=box[0].url.split('#confirm=')[1];
 assert.equal((await send('confirm',{key},browser+'x')).status,401);
 const results=await Promise.all([send('confirm',{key},browser),send('confirm',{key},browser)]);
 assert.deepEqual(results.map(x=>x.status).sort(),[204,401]);
 const session=cookie(results.find(x=>x.status===204));
 assert.equal(resolve(session).searchAccess,'owner');
 assert.equal((await send('logout',{},session)).status,204);
 assert.equal(resolve(session),null);
});
test('expiry, origin, missing delivery, rate limits',async()=>{
 const {send,box,advance}=setup();
 assert.equal((await setup(false).send('request',{email:owner})).status,503);
 assert.equal((await send('request',{email:owner},'','https://other.test')).status,403);
 const browser=cookie(await send('request',{email:owner}));
 const key=box[0].url.split('#confirm=')[1];
 for(let i=0;i<2;i++)await send('request',{email:owner});
 assert.equal((await send('request',{email:owner})).status,429);
 advance(600000);
 assert.equal((await send('confirm',{key},browser)).status,401);
});
test('logging in on a second device restores the same profile with an independent session',async()=>{
 const {send,box,resolve,advance}=setup();
 async function signin(){
  const browser=cookie(await send('request',{email:owner}));
  return cookie(await send('confirm',{key:box.at(-1).url.split('#confirm=')[1]},browser));
 }
 const phone=await signin(),tablet=await signin();
 assert.notEqual(phone,tablet);
 assert.equal(resolve(phone).principal,resolve(tablet).principal);
 await send('logout',{},phone);
 assert.ok(resolve(tablet));
 advance(7*86400000);
 assert.equal(resolve(tablet),null);
});
