async function authPost(action,data={}){
 return fetch('/en/search/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store'});
}
function showLogin(key){
 const main=document.getElementById('main');
 document.querySelector('.topbar').hidden=true;
 main.innerHTML='<p class="kicker">The Floating Opera</p><h1>Private preview</h1><form id="login"><div class="field"><label for="address">Email address</label><input required type="email" id="address" autocomplete="email" maxlength="254"></div><p class="intro">Open the link in this browser within 10 minutes. Allow essential cookies to stay signed in.</p><button class="primary">Email me a sign-in link</button></form><p id="feedback" role="status"></p>';
 const form=document.getElementById('login'),feedback=document.getElementById('feedback');
 if(key)form.innerHTML='<p class="intro">Continue in the browser where you requested this link.</p><button class="primary">Confirm sign-in</button>';
 const button=form.querySelector('button');
 form.onsubmit=async e=>{
  e.preventDefault();button.disabled=true;
  feedback.textContent='Please wait…';
  try{
   const result=await authPost(key?'confirm':'request',key?{key}:{email:document.getElementById('address').value});
   if(result.status===204){location.replace('/en/search');return}
   if(result.status===202){
    button.textContent='Resend link';
    feedback.textContent='If this address has access, check your inbox. Use the latest link in this browser.';
   }else if(result.status===429)feedback.textContent='Too many requests. Please try again in 10 minutes.';
   else if(result.status===503)feedback.textContent='Email sign-in is currently unavailable. No link was sent.';
   else if(key)feedback.innerHTML='Link invalid or expired. <a href="/en/search">Request a new link</a>';
   else feedback.textContent='Please check your email address and try again.';
  }catch{feedback.textContent='Please check your connection and try again.'}
  finally{button.disabled=false}
 };
}

async function start(){
const key=new URLSearchParams(location.hash.slice(1)).get('confirm');
if(key){history.replaceState(null,'','/en/search');return showLogin(key)}

const response=await fetch('/en/search/listings',{cache:'no-store'});
if(response.status===401)return showLogin();
if(!response.ok)throw Error('Unavailable');
const records=await response.json();
const profileURL='/en/search/profile';
const profileResponse=await fetch(profileURL,{cache:'no-store'});
if(!profileResponse.ok)throw Error('Profile unavailable');
const profile=await profileResponse.json();
'use strict';
const KEY='floating-search-v2';
const today=()=>Date.parse(new Date().toISOString().slice(0,10));
const listings=records.map(x=>({...x,deadline:Date.parse(x.deadline),published:x.published?Date.parse(x.published):null}));
const TYPES=['Jobs & Auditions','Competitions','Young Artist Programmes','Masterclasses & Training','Residencies'];
const roles=[
 {id:'singing',name:'Singing',icon:'🎙',color:'#dce6f3',subtitle:'Opera singers & choristers',specs:['Soprano','Mezzo-soprano','Contralto','Countertenor','Tenor','Baritone','Bass-baritone','Bass']},
 {id:'piano',name:'Piano & Vocal Coaching',icon:'🎹',color:'#e9dbea',subtitle:'Répétiteurs, vocal coaches & accompanists',specs:['Répétiteur','Vocal coach','Accompanist']},
 {id:'conducting',name:'Conducting',icon:'✧',color:'#eee1c8',subtitle:'Opera conductors & chorus masters',specs:['Opera conductor','Opera chorus master']},
];
const roleBy=id=>roles.find(x=>x.id===id)||roles[0];
const typeList=s=>s?.role==='composition'?[...TYPES,'Commissions']:TYPES;
const allSpecs=s=>{const available=roleBy(s.role).specs;return s.spec==='*'?[...available]:available.filter(v=>Array.isArray(s.spec)?s.spec.includes(v):s.spec===v)};
const storedSpec=(role,values)=>{const available=roleBy(role).specs,chosen=available.filter(v=>values.includes(v));return !chosen.length?'':chosen.length===available.length?'*':chosen.length===1?chosen[0]:chosen};
const label=s=>{const chosen=allSpecs(s);return chosen.length===roleBy(s.role).specs.length&&chosen.length>1?(s.role==='singing'?'All voices':roleBy(s.role).name):chosen.join(' · ')};
const workLabels={solo:'Solo only',chorus:'Chorus only',both:'Both solo and chorus'};
const askWork=s=>s.role==='singing'&&s.types.includes(TYPES[0]);
const work=s=>askWork(s)?s.work||'both':'both';
function accepts(s,x){
 const sections=x.match[s.role]||{};
 const wanted=allSpecs(s);
 return Object.entries(sections).some(([section,options])=>
  (x.type!==TYPES[0]||work(s)==='both'||work(s)===section)&&options.some(v=>wanted.includes(v)));
}
function workOptions(s,action){
 return '<div class="options">'+Object.entries(workLabels).map(([k,t])=>option(t,'',work(s)===k,action,k)).join('')+'</div>';
}
function renderWork(){
 return nav('Step 4 of 4')+heading('Solo or chorus?','This choice applies only to Jobs & Auditions.',label(draft))+workOptions(draft,'pick-work')+btn('Show opportunities','show-results');
}
const COUNTRIES=[...new Set(listings.map(x=>x.country))].sort();
const main=document.getElementById('main'),overlay=document.getElementById('overlay'),toastNode=document.getElementById('toast');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const a=(action,value='')=>'data-action="'+esc(action)+'" data-value="'+esc(value)+'"';
const btn=(text,action,value='',cls='primary',disabled=false)=>'<button class="'+cls+'" '+a(action,value)+(disabled?' disabled':'')+'>'+text+'</button>';
const link=(text,action,value='',cls='linkbtn')=>btn(text,action,value,cls);
const uid=()=>Math.random().toString(36).slice(2,10);
let S={...profile},screen=S.searches.length?'feed':'home',hist=[],draft=null,current=null,flow='browse',editId=null,detailId=null,sort='deadline',modal=null,toastTimer,prevFocus=null;
const catalog=()=>listings;
let saving=false;
function persist(){
 try{localStorage.setItem(KEY,JSON.stringify({theme:S.theme}))}catch{}
}
async function commit(changes){
 if(saving)return false;
 saving=true;
 try{
  const {theme,bookmarks,searches,revision}={...S,...changes};
  const res=await fetch(profileURL,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({theme,bookmarks,searches,revision})});
  if(res.status===409){
   showModal('My Feed changed','<p>Your changes were not saved. Reload the latest version before trying again.</p>'+btn('Reload My Feed','reload'));
   return false;
  }
  if(!res.ok)throw Error();
  const result=await res.json();
  if(result.revision!==revision+1)throw Error();
  Object.assign(S,changes,{revision:result.revision});
  persist();return true;
 }catch{
  showModal('Could not confirm changes','<p>Check your connection and reload to see what was saved.</p>'+btn('Reload','reload'));
  return false;
 }finally{saving=false}
}
const date=t=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(t));
const lamp=document.getElementById('lamp');
let fadeTimer;
function theme(){const mode=S.theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):S.theme;const root=document.documentElement;
 if(root.dataset.theme!==mode){
  root.classList.add('theme-fade');
  clearTimeout(fadeTimer);
  fadeTimer=setTimeout(()=>root.classList.remove('theme-fade'),260);
  root.dataset.theme=mode;
 }
 lamp.title=mode==='dark'?'Switch to light mode':'Switch to dark mode';
 lamp.setAttribute('aria-label',lamp.title);
}
async function toggleTheme(){
 if(saving)return;
 const preference=document.documentElement.dataset.theme==='dark'?'light':'dark';
 const old=S.theme;S.theme=preference;theme();
 if(!await commit({theme:preference})){S.theme=old;theme()}
}
lamp.addEventListener('click',toggleTheme);
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',theme);
function toast(t){clearTimeout(toastTimer);toastNode.textContent=t;toastNode.classList.add('show');toastTimer=setTimeout(()=>toastNode.classList.remove('show'),2700)}
function go(next,replace=false){closeModal();if(!replace&&next!==screen)hist.push({screen,scroll:window.scrollY,detailId,sort,
 ...(screen==='results'?{savedResults:{current:structuredClone(current),flow,editId}}:{})});screen=next;render(true);window.scrollTo(0,0);if(next!=='home')main.focus({preventScroll:true})}
function back(){closeModal();const h=hist.pop();if(h){screen=h.screen;detailId=h.detailId;sort=h.sort;
 if(h.savedResults)({current,flow,editId}=h.savedResults);
 render(true);window.scrollTo(0,h.scroll||0);main.focus({preventScroll:true})}else{screen=S.searches.length?'feed':'home';render(true);window.scrollTo(0,0)}}
function landing(){hist=[];go(S.searches.length?'feed':'home',true)}
const nav=(step='',backText='Back')=>'<div class="navline">'+link('‹ '+backText,'back')+'<span>'+esc(step)+'</span></div>';
const heading=(h,p='',k='')=>(k?'<p class="kicker">'+esc(k)+'</p>':'')+'<h1>'+esc(h)+'</h1>'+(p?'<p class="intro">'+esc(p)+'</p>':'');
function option(text,desc,on,action,val,radio=false,disabled=false){return '<button class="option'+(on?' selected':'')+'" '+a(action,val)+' aria-pressed="'+on+'"'+(disabled?' disabled':'')+'><span>'+esc(text)+(desc?'<span class="detail">'+esc(desc)+'</span>':'')+'</span><span class="'+(radio?'radio-dot':'checkbox')+(on?' checked':'')+'" aria-hidden="true">'+(on?'✓':'')+'</span></button>'}
const summaryRows=rows=>'<dl class="summary">'+rows.map(([k,v])=>'<div class="row"><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
function newSearch(role){return {id:uid(),role,spec:'',types:[],countries:[]}}
function description(s){return (s.countries.length?s.countries.join(', '):'Worldwide')+' · '+(s.types.length===typeList(s).length?'All opportunities':s.types.length?s.types.join(', ') : 'Choose types')+(askWork(s)?' · '+workLabels[work(s)]:'')}
function sameSearch(x,y){return work(x)===work(y)&&x.role===y.role&&allSpecs(x).join('|')===allSpecs(y).join('|')&&x.types.slice().sort().join('|')===y.types.slice().sort().join('|')&&x.countries.slice().sort().join('|')===y.countries.slice().sort().join('|')}
async function saveCurrent(){
 const chosen={...current,types:[...current.types],countries:[...current.countries]};
 let next=S.searches;
 if(editId){
   chosen.id=editId;next=S.searches.map(s=>s.id===editId?chosen:s);
 }else if(!S.searches.some(s=>sameSearch(s,chosen))){chosen.id=uid();next=[...S.searches,chosen]}
 if(next!==S.searches&&!await commit({searches:next}))return;
 current={...chosen};editId=null;flow='browse';hist=[];go('feed',true);toast('Search saved to My Feed')
}
function matched(s){return catalog().filter(x=>x.deadline>today()&&accepts(s,x)&&s.types.includes(x.type)&&(!s.countries.length||s.countries.includes(x.country)))}
function sorted(items){return [...items].sort((x,y)=>(sort==='deadline'?0:(y.published||0)-(x.published||0))||x.deadline-y.deadline||x.id.localeCompare(y.id))}
function feedItems(){const map=new Map();S.searches.forEach(s=>matched(s).forEach(x=>map.set(x.id,x)));return sorted([...map.values()])}
function card(x,expired=false){
 const saved=S.bookmarks.includes(x.id);
 return '<article class="card"><div class="cardtop"><div><p class="category">'+esc(x.type)+'</p><h3><button '+a('detail',x.id)+'>'+esc(x.title)+'</button></h3><p>'+esc(x.company)+' · '+esc(x.city)+', '+esc(x.country)+'</p></div><button class="bookmark'+(saved?' on':'')+'" '+a('bookmark',x.id)+' aria-label="'+(saved?'Remove bookmark':'Save opportunity')+'" aria-pressed="'+saved+'">'+(saved?'♥':'♡')+'</button></div><div class="date">'+(expired?'<span class="status expired">Deadline passed</span>':'Deadline · <strong>'+date(x.deadline)+'</strong>')+'</div>'+(x.published?'<div class="meta">Published '+date(x.published)+'</div>':'')+'<div class="cardfoot"><span class="fine">'+esc(x.pay)+'</span>'+link('View details','detail',x.id)+'</div></article>'
}
function toolbar(){return '<div class="toolbar"><span class="muted small"><strong>Sort by</strong></span><div class="seg"><button '+a('sort','deadline')+' class="'+(sort==='deadline'?'on':'')+'" aria-pressed="'+(sort==='deadline')+'">Deadline</button><button '+a('sort','newest')+' class="'+(sort==='newest'?'on':'')+'" aria-pressed="'+(sort==='newest')+'">Newest</button></div></div>'}
function renderHome(){
 return heading('Find opportunities in…','Choose one area to get started.')+'<div class="rolegrid">'+roles.map(r=>'<button class="role" '+a('role',r.id)+'><span class="role-icon" data-role-icon="'+r.id+'" aria-hidden="true"><span>'+r.icon+'</span></span><span class="role-name">'+esc(r.name)+'<small>'+esc(r.subtitle)+'</small></span><span class="chev" aria-hidden="true">›</span></button>').join('')+'</div>'
}
function renderSpec(){
 const r=roleBy(draft.role),chosen=allSpecs(draft),multi=r.id==='singing',all=chosen.length===r.specs.length;
 return nav(multi?'Step 2':'Step 2 of 3')+heading(multi?'Which voice types?':'Which specialisation?',multi?'Select as many as you like.':'Choose one. You can add another search later.',r.name)+'<div class="options">'+r.specs.map(v=>option(v,'',chosen.includes(v),'spec',v,!multi)).join('')+(r.specs.length>1?option(multi?'All voices':'All specialisations',multi?'Select every voice type':'See every specialisation in this area',all,'spec','*',!multi):'')+'</div>'+btn('Continue','to-types','','primary',!chosen.length)
}
function renderTypes(){
 const ts=typeList(draft),all=ts.every(t=>draft.types.includes(t));
 return nav(draft.role==='singing'?'Step 3':'Step 3 of 3')+heading('What kind of opportunity?','Select as many as you like.',label(draft))+'<div class="options">'+ts.map(t=>option(t,'',draft.types.includes(t),'toggle-type',t)).join('')+option('All opportunities','Select every type',all,'all-types')+'</div>'+btn(askWork(draft)?'Continue':'Show opportunities','next-types','','primary',draft.types.length===0)
}
function renderResults(){
 const items=sorted(matched(current));
 const adding=flow==='add'||flow==='edit';
 return nav('Results','Edit search')+heading(label(current),items.length+' matching '+(items.length===1?'opportunity':'opportunities'))+'<div class="chips">'+btn(current.types.length===typeList(current).length?'All opportunities':current.types.length===1?esc(current.types[0]):current.types.length+' opportunity types','filter','types','chip active')+(askWork(current)?btn(workLabels[work(current)],'filter','work','chip active'):'')+btn(current.countries.length?esc(current.countries.length===1?current.countries[0]:current.countries.length+' countries'):'Worldwide','filter','countries','chip')+'</div>'+toolbar()+(adding?'<div class="actions" >'+btn(flow==='edit'?'Update saved search':'Add to My Feed','save-search')+'</div>':'')+(items.length?items.map(x=>card(x)).join(''):'<div class="empty"><h2>No matches yet</h2><p>You can change your filters or save this search to see new opportunities when they appear.</p>'+(!adding?'<div class="actions">'+btn('Save this search','save-search','','secondary')+'</div>':'')+'</div>')
}
function renderDetail(){
 const x=catalog().find(y=>y.id===detailId);if(!x)return renderHome();
 return nav('Opportunity')+'<p class="kicker">'+esc(x.type)+'</p><div class="cardtop"><h1>'+esc(x.title)+'</h1><button class="bookmark '+(S.bookmarks.includes(x.id)?'on':'')+'" '+a('bookmark',x.id)+' aria-label="Save or remove opportunity" aria-pressed="'+S.bookmarks.includes(x.id)+'">'+(S.bookmarks.includes(x.id)?'♥':'♡')+'</button></div><p class="intro">'+esc(x.company)+' · '+esc(x.city)+', '+esc(x.country)+'</p>'+summaryRows([['Specialisation',x.specialization],['Deadline',date(x.deadline)],['Published',x.published?date(x.published):'Not stated'],['Payment',x.pay]])+'<div class="section"><h2>About this opportunity</h2><p >'+esc(x.description||'See the original listing for requirements and application details.')+'</p></div><div class="actions">'+'<a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(x.source)+'">View original listing ↗</a>'+btn('Explore similar opportunities','similar',x.id,'secondary')+'</div><p class="fine center">Check eligibility and closing times with the organiser.</p>'
}
function renderSaved(){
 const items=S.bookmarks.map(id=>catalog().find(x=>x.id===id)).filter(Boolean),now=items.filter(x=>x.deadline>today()),old=items.filter(x=>x.deadline<=today());
 return nav()+heading('Saved opportunities',now.length+' active '+(now.length===1?'opportunity':'opportunities'))+(now.length?now.map(x=>card(x)).join(''):'<div class="empty"><h2>No active bookmarks</h2><p>Save opportunities using the heart on each card.</p></div>')+(old.length?'<details><summary>Expired opportunities ('+old.length+')</summary>'+old.map(x=>card(x,true)).join('')+'</details>':'')+(items.length===0?'<div class="actions">'+btn('Find opportunities','new-browse','','secondary')+'</div>':'')
}
function renderFeed(){
 const items=feedItems();return '<div class="feed-header"><h1>My Feed</h1>'+link('Edit my feed','edit-feed')+'</div><p class="intro">'+items.length+' matching '+(items.length===1?'opportunity':'opportunities')+'</p>'+(S.searches.length?'<div class="chips">'+S.searches.map(s=>btn(esc(label(s)),'single-feed',s.id,'chip')).join('')+'</div>':'')+(S.searches.length?toolbar():'')+(items.length?items.map(x=>card(x)).join(''):'<div class="empty"><h2>'+(!S.searches.length?'Your feed starts here':'No matching opportunities yet')+'</h2><p>'+(!S.searches.length?'Add a search for a role or specialisation that interests you.':'New matches will appear automatically. Your searches are saved.')+'</p><div class="actions">'+btn(!S.searches.length?'Add your first search':'Edit my feed',!S.searches.length?'new-add':'edit-feed')+'</div></div>')
}
function renderEditFeed(){
 return nav()+heading('Edit my feed','Manage your saved searches.')+S.searches.map(s=>'<div class="search-row"><div><h3>'+esc(label(s))+'</h3><p class="fine">'+esc(description(s))+'</p><div>'+link('Edit','edit-search',s.id)+link('Remove','remove-search',s.id,'linkbtn dangertext')+'</div></div><span class="pill">Saved</span></div>').join('')+'<div class="actions">'+btn('Add another search','new-add')+'</div>'+link('Done','feed','','linkbtn center')
}
function render(animate=false){
 theme();persist();const sc=document.getElementById('saved-count');sc.textContent=S.bookmarks.length;document.getElementById('saved').classList.toggle('has-saves',S.bookmarks.length>0);
 const f={home:renderHome,spec:renderSpec,types:renderTypes,work:renderWork,results:renderResults,detail:renderDetail,saved:renderSaved,feed:renderFeed,editfeed:renderEditFeed}[screen]||renderHome;
 const focused=document.activeElement?.closest?.('[data-action]');const focusAction=focused?.dataset.action,focusValue=focused?.dataset.value;main.innerHTML=f();if(!animate&&focusAction&&focused&&!focused.isConnected){[...main.querySelectorAll('[data-action]')].find(el=>el.dataset.action===focusAction&&el.dataset.value===focusValue)?.focus({preventScroll:true})}main.classList.remove('enter');if(animate){void main.offsetWidth;main.classList.add('enter')}
}
let filterDraft=null;
function showModal(title,html){if(!overlay.innerHTML)prevFocus=document.activeElement;modal={title};overlay.innerHTML='<div class="sheet-mask" '+a('dismiss')+'><section class="sheet" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="sheet-title"><h2>'+esc(title)+'</h2><button class="iconbtn" '+a('close')+' aria-label="Close">×</button></div>'+html+'</section></div>';document.getElementById('menu').setAttribute('aria-expanded','true');overlay.querySelector('button')?.focus({preventScroll:true})}
function closeModal(){filterDraft=null;if(!overlay.innerHTML)return;overlay.innerHTML='';modal=null;document.getElementById('menu').setAttribute('aria-expanded','false');if(prevFocus?.isConnected)prevFocus.focus({preventScroll:true});prevFocus=null}
function openMenu(){
 let items=[['Find opportunities','new-browse'],['Saved opportunities ('+S.bookmarks.length+')','saved'],...(screen==='results'&&current?[['Save this search','save-search']]:[]),['My Feed','feed'],['Appearance','appearance'],['Sign out','logout']];
 showModal('Menu','<div class="menu-list">'+items.map(([t,x])=>'<button '+a(x)+'><span>'+esc(t)+'</span><span>›</span></button>').join('')+'</div><p class="fine">The Floating Opera · Private preview</p>')
}
function themeMenu(){showModal('Appearance','<p class="intro">Use your device setting or choose a theme.</p><div class="options">'+option('System','Follow your device',S.theme==='system','theme','system',true)+option('Light','',S.theme==='light','theme','light',true)+option('Dark','',S.theme==='dark','theme','dark',true)+'</div>'+btn('Done','close'))}
function showFilter(kind){
 const c=filterDraft??=structuredClone(current);let html='';
 if(kind==='work')return showModal('Solo or chorus?',workOptions(c,'filter-work'));
 if(kind==='countries'){let all=!c.countries.length;html='<p class="fine">Select countries or keep Worldwide.</p><div class="options">'+option('Worldwide','Any country',all,'filter-country','*')+COUNTRIES.map(k=>option(k,'',c.countries.includes(k),'filter-country',k)).join('')+'</div>'}
 else{const ts=typeList(c);html='<div class="options">'+ts.map(x=>option(x,'',c.types.includes(x),'filter-type',x)).join('')+option('All opportunities','Select every type',ts.every(x=>c.types.includes(x)),'filter-type','*')+'</div>'}
 showModal(kind==='countries'?'Country':'Opportunity type',html+btn('Show opportunities','close-filter',kind,'primary',kind==='types'&&!c.types.length))
}
function refreshModal(kind){const target=document.activeElement?.dataset;const scroll=overlay.querySelector('.sheet')?.scrollTop||0;showFilter(kind);const sheet=overlay.querySelector('.sheet');if(sheet){
 if(target?.action)[...sheet.querySelectorAll('[data-action]')].find(b=>b.dataset.action===target.action&&b.dataset.value===target.value)?.focus({preventScroll:true});
 sheet.scrollTop=scroll}}
async function act(action,v,e){
 const inside=!!e?.target.closest('#overlay');
 if(action==='reload'){location.reload();return}
 if(saving){toast('Saving changes…');return}
 switch(action){
 case 'back':if(screen==='results'&&['types','work'].includes(hist.at(-1)?.screen)){draft={...current};if(hist.at(-1).screen==='work'&&!askWork(current))hist.pop()}back();break;
 case 'close':closeModal();break;
 case 'dismiss':if(e.target.classList.contains('sheet-mask'))closeModal();break;
 case 'new-browse':flow='browse';editId=null;draft=null;go('home');break;
 case 'new-add':flow='add';editId=null;draft=null;go('home');break;
 case 'role':draft=newSearch(v);go('spec');break;
 case 'spec':{
   if(draft.role==='singing'){const chosen=allSpecs(draft),available=roleBy(draft.role).specs;draft.spec=storedSpec(draft.role,v==='*'?(chosen.length===available.length?[]:available):chosen.includes(v)?chosen.filter(x=>x!==v):[...chosen,v])}
   else draft.spec=v;
   render();break;
 }
 case 'to-types':if(draft&&allSpecs(draft).length)go('types');break;
 case 'toggle-type':draft.types=draft.types.includes(v)?draft.types.filter(x=>x!==v):[...draft.types,v];render();break;
 case 'all-types':{const ts=typeList(draft);draft.types=ts.every(x=>draft.types.includes(x))?[]:[...ts];render();break}
 case 'pick-work':draft.work=v;render();break;
 case 'filter-work':current.work=v;closeModal();render();break;
 case 'next-types':if(askWork(draft)){go('work');break}delete draft.work;
 case 'show-results':if(draft.types.length){if(askWork(draft))draft.work=work(draft);current={...draft,types:[...draft.types],countries:[...draft.countries]};go('results')}break;
 case 'filter':filterDraft=structuredClone(current);showFilter(v);break;
 case 'filter-country':{filterDraft.countries=v==='*'?[]:filterDraft.countries.includes(v)?filterDraft.countries.filter(x=>x!==v):[...filterDraft.countries,v];refreshModal('countries');break}
 case 'filter-type':{let ts=typeList(filterDraft);filterDraft.types=v==='*'?(ts.every(x=>filterDraft.types.includes(x))?[]:[...ts]):filterDraft.types.includes(v)?filterDraft.types.filter(x=>x!==v):[...filterDraft.types,v];refreshModal('types');break}
 case 'close-filter':if(filterDraft?.types.length){
 const needsChoice=!askWork(current)&&askWork(filterDraft);
 current=filterDraft;if(!askWork(current))delete current.work;
 closeModal();render();
 if(needsChoice){current.work='both';showFilter('work')}
 }break;
 case 'sort':sort=v;render();break;
 case 'detail':detailId=v;go('detail');break;
 case 'similar':{
 const x=catalog().find(y=>y.id===v);
 const valid=Object.keys(x.match).filter(k=>Object.values(x.match[k]).flat().length);
 const role=valid.includes(current?.role)?current.role:valid[0];
 const options=Object.values(x.match[role]).flat();
 const prior=current?.role===role?allSpecs(current).filter(t=>options.includes(t)):[];
 flow='browse';editId=null;current={...newSearch(role),spec:storedSpec(role,prior.length?prior:options),types:[...TYPES]};go('results');break}
 case 'bookmark':{
 const had=S.bookmarks.includes(v);
 if(await commit({bookmarks:had?S.bookmarks.filter(x=>x!==v):[...S.bookmarks,v]})){
 render();toast(had?'Removed from Saved opportunities':S.hintSeen?'Opportunity saved':'Saved. Use the heart in the header to view bookmarks.');S.hintSeen=true}
 break}
 case 'saved':go('saved');break;
 case 'save-search':closeModal();await saveCurrent();break;
 case 'feed':hist=[];go('feed',true);break;
 case 'edit-feed':go('editfeed');break;
 case 'single-feed':{const s=S.searches.find(x=>x.id===v);if(s){current={...s,types:[...s.types],countries:[...s.countries]};flow='browse';editId=s.id;go('results')}break}
 case 'edit-search':{const s=S.searches.find(x=>x.id===v);if(s){draft={...s,types:[...s.types],countries:[...s.countries]};editId=s.id;flow='edit';go('spec')}break}
 case 'remove-search':showModal('Remove this search?','<p class="intro">This search will be removed from My Feed. Your bookmarks will stay saved.</p><div class="actions">'+btn('Remove saved search','remove-confirm',v)+btn('Keep search','close','','secondary')+'</div>');break;
 case 'remove-confirm':if(await commit({searches:S.searches.filter(s=>s.id!==v)})){closeModal();render();toast('Search removed')}break;
 case 'logout':{
  closeModal();
  try{const result=await authPost('logout');if(result.status!==204)throw Error();location.replace('/en/search')}
  catch{toast('Could not sign out. Please try again.')}
  break}
 case 'appearance':themeMenu();break;
 case 'theme':if(await commit({theme:v})){theme();themeMenu()}break;
 }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b&&!b.disabled){if(b.dataset.action==='dismiss'&&e.target!==b)return;act(b.dataset.action,b.dataset.value,e)}});
document.getElementById('home').addEventListener('click',landing);document.getElementById('saved').addEventListener('click',()=>go('saved'));document.getElementById('menu').addEventListener('click',()=>overlay.innerHTML?closeModal():openMenu());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&overlay.innerHTML)closeModal();if(e.key==='Tab'&&overlay.innerHTML){const fs=[...overlay.querySelectorAll('button:not(:disabled),a,input,select')];if(fs.length){const first=fs[0],last=fs.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}}});
render();

}
start().catch(()=>{document.getElementById('main').innerHTML='<h1>Search unavailable</h1><p>Please reload the page to try again.</p><a href="/en/search">Reload search</a>'});
