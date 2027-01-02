const fs=require('node:fs'),assert=require('node:assert/strict');
const profile={searches:[],theme:"system",bookmarks:[],revision:0};
const records=JSON.parse(fs.readFileSync(0,'utf8'));
const noop=()=>{},el={classList:{toggle:noop,remove:noop,add:noop},focus:noop,setAttribute:noop,addEventListener:noop,querySelector:noop,dataset:{}};
const document={getElementById:()=>({...el}),addEventListener:noop,documentElement:el},window={scrollTo:noop},matchMedia=()=>({});
const script=fs.readFileSync('web/app.js','utf8').split('const profile=await profileResponse.json();')[1].split('\n}\nstart().catch')[0];
const test=`
render();
for(const role of roles){
 act('role',role.id);
 act('spec','*');act('to-types');act('all-types');act('next-types');
 if(screen==='work')act('show-results');
 assert.equal(screen,'results');
 console.log(role.id,matched(current).length);
}
act('filter','types');act('filter-type','*');
assert.equal(filterDraft.types.length,0);
act('close');assert.deepEqual(current.types,TYPES);
act('filter','countries');act('filter-country','UK');act('close');
assert.deepEqual(current.countries,[]);
act('filter','countries');act('filter-country','UK');act('close-filter','countries');
assert.deepEqual(current.countries,['UK']);
const original=structuredClone(current);
for(const x of listings){
 assert(!card(x).includes('1970'));
 act('detail',x.id);
 assert(main.innerHTML.includes(esc(x.source)));
 act('similar',x.id);
 assert(matched(current).includes(x));
 act('back');assert.equal(screen,'detail');assert.equal(detailId,x.id);
 act('back');assert.equal(screen,'results');assert.deepEqual(current,original);
}
for(let i=1;i<256;i++){
 const spec=roles[0].specs.filter((v,j)=>i&(1<<j));
 const search={role:'singing',spec,countries:[],types:TYPES};
 for(const work of ['solo','chorus','both']){
  const ids=matched({...search,work}).map(x=>x.id);
  assert.equal(ids.length,new Set(ids).size);
 }
}
console.log('UI checks passed')
`;
eval(script+test);
