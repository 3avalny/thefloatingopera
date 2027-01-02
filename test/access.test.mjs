import assert from 'node:assert/strict';
import test from 'node:test';
import {searchRoute} from '../worker/search.mjs';
const t=Date.UTC(2027,0,2), viewer={who:'viewer',until:t+1},owner={...viewer,searchAccess:'owner'};
const call=(auth,filename='listings',method='GET')=>searchRoute(new Request('https://example.org/en/search/'+filename,{method}),auth,{'index.html':'preview'},[{deadline:'2027-01-01'},{deadline:'2027-01-02'},{deadline:'2027-01-03'}],t);
test('anonymous and expired sessions fail closed',()=>{
 for(const a of [null,{}, {...owner,until:t},{...owner,until:undefined}])
  for(const f of ['','listings','app.js'])assert.equal(call(a,f).status,401);
});
test('a legacy session cannot fetch the snapshot',()=>assert.equal(call(viewer).status,403));
test('only future listings, no caching',async()=>{
 const r=call(owner);
 assert.deepEqual(await r.json(),[{deadline:'2027-01-03'}]);
 assert.match(r.headers.get('Cache-Control'),/no-store/);
 assert.equal(call(owner,'listings','POST').status,405);
 assert.equal(call(owner,'__proto__').status,404);
});
