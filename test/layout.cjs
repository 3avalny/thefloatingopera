const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
// Synthetic long strings only. No network or database required.
const records=Array.from({length:8},(_,i)=>({
 id:'example-'+i,title:'An exceptionally long audition title for a bass or baritone '+i,
 company:'InternationalCompanyWithAVeryLongNameForTesting',city:'Example City',country:'United Kingdom',
 type:'Jobs & Auditions',match:{singing:{solo:['Bass','Baritone']}},specialization:'Bass / Baritone',
 description:'Example opportunity',source:'https://example.test/original',pay:'Not stated',deadline:'2099-01-01'
}));
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium'});
try{
for(const [width,height] of [[320,568],[390,844],[768,1024],[1024,768],[1440,900]]){
 const page=await browser.newPage({viewport:{width,height},colorScheme:width%3?'dark':'light',reducedMotion:'reduce'});
 page.setDefaultTimeout(2400);
 const errs=[];
 page.on('pageerror',e=>errs.push(e.message));
 let profile={theme:'system',revision:0,searches:[],bookmarks:[]};
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!=='https://example.test')return route.abort();
  const name=u.pathname.split('/').pop();
  if(name==='profile'){
   if(req.method()==='PUT')profile={...req.postDataJSON(),revision:profile.revision+1};
   return route.fulfill({json:profile});
  }
  if(name==='listings')return route.fulfill({json:records});
  if(name==='search'||['app.js','boot.js','style.css'].includes(name))return route.fulfill({path:'web/'+(name==='search'?'index.html':name)});
  return route.abort();
 });
 const control=(a,v)=>page.locator('[data-action="'+a+'"]'+(v?'[data-value="'+v+'"]':'')).first();
 const click=(a,v)=>control(a,v).click();
 async function check(step){
  const over=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  if(over>0)errs.push(step+' overflow '+over);
 }
 await page.goto('https://example.test/en/search');
 await control('role').waitFor();await check('home');
 await click('role','singing');await click('spec','Bass');await click('spec','Baritone');await check('voices');
 await click('to-types');await click('all-types');await check('types');
 await click('next-types');await check('work');await click('show-results');await check('results');
 const detail=page.locator('.card h3 button').nth(4);
 await detail.scrollIntoViewIfNeeded();
 const y=await page.evaluate(()=>scrollY);
 await detail.click();await check('detail');await click('back');
 if(Math.abs(y-await page.evaluate(()=>scrollY))>1)errs.push('scroll');
 await click('filter','types');await click('filter-type','*');await page.keyboard.press('Escape');
 if(!await page.locator('.card').count())errs.push('cancel dropped results');
 console.log(width,errs);assert.deepEqual(errs,[]);
 await page.close();
}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
