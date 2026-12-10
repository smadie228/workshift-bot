/* Additional final design acceptance: actual candidate app, no business database. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const puppeteer=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {makeServer}=require('./preview_mononoke.cjs');
const out=path.join(__dirname,'acceptance');fs.mkdirSync(out,{recursive:true});
let scenario='night';const server=makeServer(()=>scenario);
const results=[],errors=[],badRequests=[],failedAssets=[];
const check=(name,val,detail)=>{results.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail))};
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 b=await puppeteer.launch({headless:true,args:['--disable-extensions','--no-first-run']});
 const p=await b.newPage();p.setDefaultTimeout(5000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400&&r.url().includes('/mini/assets/'))failedAssets.push({url:r.url(),status:r.status()})});
 await p.setRequestInterception(true);p.on('request',req=>{if(req.url().includes('/mini/api/')||(req.url().startsWith('http')&&!req.url().startsWith(url))){badRequests.push(req.url());req.abort();}else req.continue()});
 await p.evaluateOnNewDocument(()=>{if(location.protocol==='http:')try{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','off');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch(e){}});
 await p.setViewport({width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});
 // Fixed fictional reference date only in browser tests; no production clock change.
 await p.evaluateOnNewDocument(()=>{const RealDate=Date;const fixed=RealDate.parse('2026-12-09T18:17:00Z');const t=performance.now();const now=()=>fixed+performance.now()-t;window.Date=new Proxy(RealDate,{construct(target,args){return new target(...(args.length?args:[now()]))},apply(){return new RealDate(now()).toString()},get(target,key,receiver){return key==='now'?now:Reflect.get(target,key,receiver)}})});
  const ready=async()=>{await p.goto(url,{waitUntil:'networkidle0'});await p.waitForFunction(()=>document.getElementById('home-hours').textContent!=='—')};
 const nav=async(tab)=>{await p.click('.bottom-nav [data-nav='+tab+']');await p.waitForFunction(t=>document.body.dataset.page===t,{},tab);await p.evaluate(()=>scrollTo(0,0));await new Promise(r=>setTimeout(r,150))};
 const appearance=async(scene)=>{await nav('home');await p.click('#home-scene-toggle');await p.click('#home-scene-panel [data-home-scene='+scene+']');await p.keyboard.press('Escape');await p.waitForFunction(s=>document.body.dataset.homeScene===s,{},scene)};
 const geometry=()=>p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,bad:[...document.querySelectorAll('.masthead button,.page.shown button,.bottom-nav button')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>({label:e.textContent.trim().slice(0,30),rect:e.getBoundingClientRect()})).filter(x=>x.rect.left< -1||x.rect.right>innerWidth+1).map(x=>x.label)}));
 await ready();
 for(const scene of ['night','forest','dusk']){
   await appearance(scene);
   for(const theme of ['dark','light']){
    if(await p.$eval('body',e=>e.dataset.theme)!==theme)await p.click('#theme-switch');
    for(const tab of ['home','calendar','salary','review']){
     await nav(tab);let g=await geometry();
     check(scene+'/'+theme+'/'+tab,g.width===390&&g.scroll<=391&&!g.bad.length,g);
     await p.screenshot({path:path.join(out,scene+'-'+theme+'-'+tab+'.png'),fullPage:false});
    }
   }
 }
 await appearance('night');if(await p.$eval('body',e=>e.dataset.theme)!=='dark')await p.click('#theme-switch');
 await nav('home');
 check('Original approved illustration rendered',await p.$eval('#home-art',e=>getComputedStyle(e).backgroundImage.includes('detail-card-art-578972745db1.webp')));
 check('Brand mask loaded',await p.$eval('.mn-emblem img',e=>e.complete&&e.naturalWidth===148));
 await p.click('#mn-top-week [aria-current=date]');await p.waitForFunction(()=>!document.getElementById('day-sheet').hidden);
 await p.screenshot({path:path.join(out,'night-dark-day-editor.png')});
 await p.keyboard.press('Escape');await nav('home');await p.click('#home-payment');await p.waitForFunction(()=>!document.getElementById('workspace-sheet').hidden);
 await p.screenshot({path:path.join(out,'night-dark-payment.png')});
 await p.keyboard.press('Escape');
 for(const s of ['night','day','off','idle','completed','active','break']){
   scenario=s;await ready();
   const v=await p.evaluate(()=>({state:document.querySelector('.work-card').dataset.mnShift,label:document.getElementById('idle-title').textContent,action:document.getElementById('shift-action').textContent,live:!document.getElementById('live-time').hidden,timeline:!document.getElementById('mn-plan-timeline').hidden,br:!document.getElementById('break-action').hidden}));
   let ok=v.state===s;
   if(s==='night'||s==='day')ok=ok&&v.timeline&&!v.live&&v.action==='Пришёл';
   if(s==='active'||s==='break')ok=ok&&v.live&&!v.timeline&&v.action==='Ушёл'&&v.br===(s==='break');
   if(['off','idle','completed'].includes(s))ok=ok&&!v.timeline&&!v.live;
   check('Actual state '+s,ok,v);
   await p.screenshot({path:path.join(out,'state-'+s+'.png')});
 }
 check('No private or external requests',badRequests.length===0,badRequests);
 check('All used artwork served',failedAssets.length===0,failedAssets);
 check('No uncaught JS errors',errors.length===0,errors);
}catch(e){errors.push(e.stack);console.log(e.stack)}finally{
 if(b)await b.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));
 const report={status:results.length&&results.every(r=>r.passed)&&!errors.length?'passed':'needs-fixes',checks:results.length,passed:results.filter(r=>r.passed).length,results,errors,failedAssets,badRequests,productionDataUsed:false,realPhoneTested:false,screenshots:fs.readdirSync(out).filter(f=>f.endsWith('.png')).length};
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log('V151_ACCEPTANCE',JSON.stringify({status:report.status,checks:report.checks,passed:report.passed,screenshots:report.screenshots,errors,failed:results.filter(x=>!x.passed)}));if(report.status!=='passed')process.exitCode=1;
}
})();
