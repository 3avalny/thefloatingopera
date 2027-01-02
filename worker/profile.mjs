// Storage adapter uses the synchronous SQL interface of the existing Durable Object.
// The principal is assigned by the server only after authentication.
const allowed = new Map([
  ['singing',['Soprano','Mezzo-soprano','Contralto','Countertenor','Tenor','Baritone','Bass-baritone','Bass']],
  ['piano',['Répétiteur','Vocal coach','Accompanist']],
  ['conducting',['Opera conductor','Opera chorus master']]
]);
const kinds=['Jobs & Auditions','Competitions','Young Artist Programmes','Masterclasses & Training','Residencies'];
const idOK=x=>typeof x==='string'&&/^[a-z0-9_-]{1,100}$/i.test(x);
const arrayOK=(arr,check)=>Array.isArray(arr)&&new Set(arr).size===arr.length&&arr.every(check);
function validSearch(s){
 if(!s||!idOK(s.id)||!allowed.has(s.role))return false;
 const choices=Array.isArray(s.spec)?s.spec:[s.spec];
 return Object.keys(s).every(k=>['id','role','spec','types','countries','work'].includes(k))&&
  (s.spec==='*'||(choices.length>0&&arrayOK(choices,v=>allowed.get(s.role).includes(v))))&&
  arrayOK(s.types,k=>kinds.includes(k))&&s.types.length>0&&
  arrayOK(s.countries,c=>typeof c==='string'&&c.length>0&&c.length<128&&!/[<>\x00-\x1f]/.test(c))&&
  (s.work===undefined||['both','solo','chorus'].includes(s.work));
}
export function validProfile(p){
 return p&&['system','light','dark'].includes(p.theme)&&arrayOK(p.bookmarks,idOK)&&
  Array.isArray(p.searches)&&p.searches.every(validSearch)&&
  new Set(p.searches.map(s=>s.id)).size===p.searches.length;
}

export async function profileRoute(request, resolveSession, sql) {
 const respond=(status,value={})=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 if(!['GET','PUT'].includes(request.method))return respond(405);
 let input;
 if(request.method==='PUT'){
  if(request.headers.get('Origin')!==new URL(request.url).origin)return respond(403);
  if(request.headers.get('Content-Type')!=='application/json')return respond(415);
  if(Number(request.headers.get('Content-Length'))>262144)return respond(413);
  try{
   const data=await request.text();
   if(data.length>262144)return respond(413);
   input=JSON.parse(data);
   if(!validProfile(input)||!Number.isSafeInteger(input.revision)||input.revision<0)return respond(400);
  }catch{return respond(400)}
 }
 // Re-check after the last await. Only synchronous operations from here to commit.
 const session=resolveSession();
 if(!session||session.searchAccess!=='owner'||!(session.until>Date.now())||!idOK(session.principal))return respond(401);
 const key=session.principal;
 sql.exec('CREATE TABLE IF NOT EXISTS search_profiles_v1 (principal TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL)');
 const row=sql.exec('SELECT revision,body FROM search_profiles_v1 WHERE principal=?',key).toArray()[0];
 const revision=row?.revision??0;
 if(!input)return respond(200,{revision,...(row?JSON.parse(row.body):{theme:'system',bookmarks:[],searches:[]})});
 if(input.revision!==revision)return respond(409,{revision});
 const {theme,searches,bookmarks}=input;
 sql.exec('INSERT INTO search_profiles_v1(principal,revision,body) VALUES(?,?,?) ON CONFLICT(principal) DO UPDATE SET revision=excluded.revision,body=excluded.body',key,revision+1,JSON.stringify({theme,searches,bookmarks}));
 return respond(200,{revision:revision+1});
}
