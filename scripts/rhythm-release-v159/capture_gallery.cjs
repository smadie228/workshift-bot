/* Reproducible screenshots of the current UI, with synthetic records only. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const pp=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {makeServer}=require('./preview_mononoke.cjs');
const server=makeServer(()=> 'night');
const output=process.env.GALLERY_OUTPUT||fs.mkdtempSync(path.join(os.tmpdir(),'rhythm-gallery-'));
fs.mkdirSync(output,{recursive:true});
const errors=[],requests=[],screens=[];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 b=await pp.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-extensions','--no-first-run',...(process.env.CI?['--no-sandbox']:[])]});
 async function page(tab,w=390,h=844,theme='dark',scene='night'){
  const p=await b.newPage();p.setDefaultTimeout(9000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url().split('?')[0])});
  await p.setRequestInterception(true);
  p.on('request',r=>{if(r.url().startsWith('data:')||(r.url().startsWith(url)&&!r.url().includes('/api/')&&r.method()==='GET'))return r.continue();requests.push(r.url());return r.abort()});
  await p.evaluateOnNewDocument((theme,scene)=>{
   try{localStorage.setItem('workshift_home_scene_v1',scene);localStorage.setItem('workshift_theme',theme);localStorage.setItem('workshift_home_motion_v1','off');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch{}
  },theme,scene);
  await p.setViewport({width:w,height:h,isMobile:w<700,hasTouch:w<700,deviceScaleFactor:1});
  await p.goto(url+'?tab='+tab,{waitUntil:'networkidle0'});
  await p.waitForFunction(()=>document.querySelectorAll('#calendar-grid button[data-day]').length>=28);
  assert.equal(await p.$eval('body',e=>e.dataset.windowDesign),'v18');
  assert.equal(await p.$eval('body',e=>e.dataset.page),tab);
  assert.equal(await p.$eval('body',e=>e.dataset.theme),theme);
  assert.equal(await p.$eval('body',e=>e.dataset.homeScene),scene);
  await p.evaluate(()=>document.fonts.ready);
  return p;
 }
 async function click(p,s){await p.waitForSelector(s,{visible:true});await p.$eval(s,e=>{if(e.disabled)throw Error('Disabled '+e.id);e.scrollIntoView({block:'center',behavior:'instant'});e.click()});await wait(250)}
 async function shot(p,n){await wait(180);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),p.viewport().width);await p.screenshot({path:path.join(output,n)});screens.push(n)}
 for(const [tab,name] of [['home','home'],['calendar','calendar'],['salary','finance'],['review','settings']]){
  const p=await page(tab);await shot(p,'mobile-'+name+'-dark.png');await p.close();
 }
 let p=await page('home');await click(p,'#mn-schedule-toggle');await shot(p,'mobile-schedule-dark.png');await click(p,'#mn-schedule-prev');await p.waitForFunction(()=>!document.getElementById('mn-schedule-history').hidden);await shot(p,'mobile-schedule-history-dark.png');await p.close();
 p=await page('calendar');await p.$eval('#calendar-open-selected',e=>e.scrollIntoView({block:'center',behavior:'instant'}));await shot(p,'mobile-calendar-day-dark.png');await click(p,'#calendar-open-selected');await shot(p,'mobile-day-editor-dark.png');await p.close();
 p=await page('calendar');await click(p,'#mn-calendar-analytics');await shot(p,'mobile-analytics-dark.png');await p.close();
 p=await page('salary');await click(p,'#salary-add-payment');await shot(p,'mobile-payment-dark.png');await p.close();
 p=await page('home',390,844,'light','forest');await shot(p,'mobile-home-light.png');await p.close();
 p=await page('home',390,844,'dark','dusk');await shot(p,'mobile-home-dusk.png');await p.close();
 p=await page('home',390,844,'dark','forest');await shot(p,'mobile-home-forest.png');await p.close();
 p=await page('review');await p.evaluate(()=>{document.getElementById('session-lock').hidden=false;document.getElementById('pin-unlock-form').hidden=false;document.getElementById('session-unlock').hidden=true;document.getElementById('security-recovery-details').hidden=false});await shot(p,'mobile-pin-lock.png');await p.close();
 p=await page('calendar',1024,1100);await shot(p,'desktop-overview-dark.png');await p.close();
 p=await page('salary',1024,1100,'light','forest');await shot(p,'desktop-finance-light.png');await p.close();
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 const result={version:'V18',status:'passed',screenshots:screens,productionDataUsed:false,authenticatedApiUsed:false,errors,unexpectedRequests:requests};
 fs.writeFileSync(path.join(output,'capture-report.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({output,...result}));
}finally{await b?.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e.stack);process.exitCode=1});
