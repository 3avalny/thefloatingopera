import {makeLogin} from './login.mjs';
import {profileRoute} from './profile.mjs';
import {searchRoute} from './search.mjs';

// The outer Worker validates its existing preview session. This module checks
// it again and requires a distinct verified account for all private data.
export async function route(request, {viewer,sql,origin,owner,deliver,assets,listings}){
 const url=new URL(request.url);
 const deny=(status=401)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
 function gate(){
  const a=viewer();
  return a?.who==='viewer'&&Number.isFinite(a.until)&&a.until>Date.now()?a:null;
 }
 if(!gate()||url.origin!==origin)return deny();
 if(!url.pathname.startsWith('/en/search/')&&url.pathname!=='/en/search')return deny(404);
 const login=makeLogin({sql,origin,owner,deliver});
 if(['/en/search/request','/en/search/confirm','/en/search/logout'].includes(url.pathname))
  return login.handle(request);
 const resolve=()=>gate()&&login.resolve(request);
 if(url.pathname==='/en/search/profile')return profileRoute(request,resolve,sql);
 const user=resolve();
 if(url.pathname==='/en/search/listings'&&!user)return deny();
 return searchRoute(request,user||{who:'viewer',until:gate()?.until},assets,listings);
}
