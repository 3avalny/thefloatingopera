import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {route} from '../worker/router.mjs';
test('closed route requires both viewer and email verification, sign-out clears data access',async()=>{
 const db=new DatabaseSync(':memory:');
 const sql={exec(s,...args){const rows=db.prepare(s).all(...args);return {toArray:()=>rows}}};
 const origin='https://example.test',owner='me@example.test',assets={'index.html':'shell'},listings=[{id:'a',deadline:'2099-01-01'}];
 let viewer=null,mail,cookie='';
 const deliver=async m=>mail=m;
 async function call(path,method='GET',data){
  const req=new Request(origin+'/en/search/'+path,{headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},method,body:JSON.stringify(data)});
  return route(req,{viewer:()=>viewer,sql,origin,owner,assets,listings,deliver});
 }
 for(const path of ['','profile','listings','request'])assert.equal((await call(path)).status,401);
 viewer={who:'viewer',until:Date.now()+600000};
 assert.equal(await (await call('')).text(),'shell');
 for(const path of ['profile','listings'])assert.equal((await call(path)).status,401);
 async function login(){
  const req=await call('request','POST',{email:owner});
  cookie=req.headers.get('set-cookie').split(';')[0];
  const confirmed=await call('confirm','POST',{key:mail.url.split('#confirm=')[1]});
  cookie=confirmed.headers.get('set-cookie').split(';')[0];
 }
 await login();
 assert.deepEqual(await (await call('listings')).json(),listings);
 const p=await (await call('profile')).json();
 p.bookmarks=['a'];
 assert.equal((await call('profile','PUT',p)).status,200);
 await call('logout','POST',{});
 assert.equal((await call('profile')).status,401);
 assert.equal((await call('listings')).status,401);
 await login();
 assert.deepEqual((await (await call('profile')).json()).bookmarks,['a']);
 viewer=null;
 assert.equal((await call('profile')).status,401);
});
