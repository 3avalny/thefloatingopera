// Called only inside the existing viewer gate. No public catalogue fallback.
export function searchRoute(request, auth, assets, listings, now=Date.now()) {
  const path=new URL(request.url).pathname;
  const headers={
    'Cache-Control':'private, no-store',
    'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
    'X-Content-Type-Options':'nosniff',
    'X-Robots-Tag':'noindex, nofollow',
    'Referrer-Policy':'no-referrer'
  };
  const respond=(status,body='',mime='text/plain')=>new Response(body,{status,headers:{...headers,'Content-Type':mime+'; charset=utf-8'}});
  if(auth?.who!=='viewer'||!Number.isFinite(auth.until)||auth.until<=now)return respond(401);
  if(request.method!=='GET')return respond(405);
  if(path==='/en/search/listings'){
    if(auth.searchAccess!=='owner')return respond(403);
    const day=new Date(now).toISOString().slice(0,10);
    return respond(200,JSON.stringify(listings.filter(row=>row.deadline>day)),'application/json');
  }
  const key=path==='/en/search'||path==='/en/search/'?'index.html':path.slice('/en/search/'.length);
  if(!['index.html','app.js','boot.js','style.css'].includes(key))return respond(404);
  const type=key.endsWith('.js')?'javascript':key.endsWith('.css')?'css':'html';
  return respond(200,assets[key],'text/'+type);
}
