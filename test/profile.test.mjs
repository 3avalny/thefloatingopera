import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import {profileRoute} from '../worker/profile.mjs';
const url='https://example.org/en/search/profile';
const data={theme:'dark',bookmarks:['a'],searches:[{id:'x',role:'singing',spec:['Bass','Baritone'],work:'solo',types:['Jobs & Auditions'],countries:[]}],revision:0};
function setup(){
 const db=new DatabaseSync(':memory:');
 const sql={exec(statement,...args){const rows=db.prepare(statement).all(...args);return {toArray:()=>rows}}};
 return (principal,body,origin='https://example.org')=>profileRoute(new Request(url,body?{method:'PUT',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),()=>({principal,searchAccess:'owner',until:Date.now()+1e5}),sql);
}
test('device sync, account separation, delete search only',async()=>{
 const call=setup();
 assert.equal((await call('one',{...data,principal:'two'})).status,200);
 assert.deepEqual(await (await call('one')).json(),{...data,revision:1});
 assert.deepEqual((await (await call('two')).json()).bookmarks,[]);
 await call('one',{...data,searches:[],revision:1});
 assert.deepEqual(await (await call('one')).json(),{...data,searches:[],revision:2});
});
test('concurrent writers cannot overwrite a newer revision',async()=>{
 const call=setup();
 const writes=await Promise.all([call('one',data),call('one',{...data,bookmarks:[]})]);
 assert.deepEqual(writes.map(x=>x.status).sort(),[200,409]);
});
test('reject invalid profile, missing principal, cross-site request',async()=>{
 const call=setup();
 assert.equal((await call(null)).status,401);
 assert.equal((await call('one',{...data,searches:[null]})).status,400);
 assert.equal((await call('one',data,'https://other.example')) .status,403);
});
