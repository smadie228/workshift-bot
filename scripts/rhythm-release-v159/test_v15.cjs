/* V15 first-pass acceptance, localhost and fictional data only. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const puppeteer=require(process.env.PUPPETEER_MODULE||'puppeteer');
const root=path.resolve(__dirname,'../../miniapp'),out=path.join(__dirname,'qa');
fs.mkdirSync(out,{recursive:true});
const routes={'/mini/':'index.html','/mini/app.js':'app.js','/mini/app.css':'app.css','/mini/logo.svg':'logo.svg','/mini/telegram-web-app.js':'vendor/telegram-web-app.js','/mini/echarts.min.js':'vendor/echarts.min.js','/mini/rhythm-motion.js':'rhythm-motion.js','/mini/rhythm-motion.css':'rhythm-motion.css'};
let scenario='night';
const server=http.createServer((req,res)=>{
 let u=new URL(req.url,'http://localhost').pathname,f=routes[u];
 if(/^\/mini\/assets\/[a-z0-9-]+\.webp$/.test(u))f=u.slice(6);
 if(!f){res.writeHead(404);res.end();return}
 let b=fs.readFileSync(path.join(root,f));
 if(f==='app.js'&&scenario!=='original'){
   // Synthetic fixtures alter only the response of this test server, never the candidate.
   const a='const kind=[null,"shift","off",null,"shift","off",null][i];';
   const kind=scenario==='off'?'off':scenario==='idle'?'null':'shift';
   let s=b.toString('utf8').replace(a,'const kind=['+(kind==='null'?'null':'"'+kind+'"')+',"shift","off",null,"shift","off",null][i];');
   if(scenario==='day')s=s.replaceAll('?"16:00":null','?"09:00":null').replaceAll('?"02:00":null','?"18:00":null').replace('next_day:kind==="shift",has_actual:false','next_day:false,has_actual:false');
   if(scenario==='night')s=s.replaceAll('?"16:00":null','?"21:00":null').replaceAll('?"02:00":null','?"08:00":null');
   b=s;
 }
 const mime=f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.webp')?'image/webp':f.endsWith('.svg')?'image/svg+xml':'text/html';
 res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'"});
 res.end(b);
});
const checks=[],errors=[],requests=[];
function check(name,val,detail){checks.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail))}
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 browser=await puppeteer.launch({headless:true,args:['--no-first-run','--disable-extensions']});
 const page=await browser.newPage();page.setDefaultTimeout(5000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.setRequestInterception(true);
 page.on('request',req=>{if(req.url().includes('/mini/api/')||(req.url().startsWith('http')&&!req.url().startsWith(url))){requests.push(req.url());req.abort();}else req.continue()});
 await page.evaluateOnNewDocument(()=>{if(location.protocol==='http:'){try{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','off');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch(e){}}});
 // Fixed fictional reference date only in browser tests; no production clock change.
 await page.evaluateOnNewDocument(()=>{const RealDate=Date;const fixed=RealDate.parse('2026-12-09T18:17:00Z');const t=performance.now();const now=()=>fixed+performance.now()-t;window.Date=new Proxy(RealDate,{construct(target,args){return new target(...(args.length?args:[now()]))},apply(){return new RealDate(now()).toString()},get(target,key,receiver){return key==='now'?now:Reflect.get(target,key,receiver)}})});
  const ready=async()=>{await page.goto(url,{waitUntil:'networkidle0'});await page.waitForFunction(()=>document.getElementById('home-hours').textContent!=='—')};
 for(const width of [320,390,768,1440]){
   await page.setViewport({width,height:width<701?844:1000,deviceScaleFactor:1,isMobile:width<701,hasTouch:width<701});
   scenario='night';await ready();
   const g=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,title:document.getElementById('idle-title').textContent,begin:document.getElementById('mn-plan-start').textContent,end:document.getElementById('mn-plan-end').textContent,caption:document.getElementById('mn-end-caption').textContent,week:document.querySelectorAll('#mn-top-week button').length,header:document.getElementById('home-scene-toggle').parentElement.className,cardTop:document.querySelector('.work-card').getBoundingClientRect().top,titleTop:document.getElementById('idle-title').getBoundingClientRect().top,out:[...document.querySelectorAll('.masthead button,#page-home button,.bottom-nav button')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>({label:e.textContent.trim().slice(0,30),r:e.getBoundingClientRect()})).filter(x=>x.r.left< -1||x.r.right>innerWidth+1).map(x=>x.label)}));
   check('Reflow '+width,g.scroll<=width+1&&g.out.length===0&&g.titleTop>=g.cardTop+8,g);
   check('Actual planned times and week '+width,g.title==='Ночная смена'&&g.begin==='21:00'&&g.end==='08:00'&&g.caption.includes('завтра')&&g.week===7,g);
   await page.screenshot({path:path.join(out,width+'-night-home.png'),fullPage:true});
   await page.click('#theme-switch');
   check('Light theme '+width,await page.$eval('body',e=>e.dataset.theme==='light'));
   await page.screenshot({path:path.join(out,width+'-light-home.png'),fullPage:true});
 }
 await page.setViewport({width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});
 scenario='night';await ready();
 await page.click('#home-scene-toggle');check('Header opens appearance',await page.$eval('#home-scene-panel',e=>!e.hidden));
 await page.keyboard.press('Escape');check('Appearance closes with Escape',await page.$eval('#home-scene-panel',e=>e.hidden));
 await page.click('#mn-top-week [aria-current=date]');await page.waitForFunction(()=>!document.getElementById('day-sheet').hidden);check('Date opens real day editor',true);
 await page.keyboard.press('Escape');await page.click('.bottom-nav [data-nav=home]');
 await page.click('#home-today-plan');await page.waitForFunction(()=>!document.getElementById('day-sheet').hidden);check('Plan opens editor',true);
 await page.keyboard.press('Escape');await page.click('.bottom-nav [data-nav=home]');
 await page.click('#home-payment');await page.waitForFunction(()=>!document.getElementById('workspace-sheet').hidden);check('Payment opens form',true);
 await page.keyboard.press('Escape');
 for(const s of ['day','off','idle','original']){
  scenario=s;await ready();
  let v=await page.evaluate(()=>({title:document.getElementById('idle-title').textContent,hidden:document.getElementById('mn-plan-timeline').hidden,start:document.getElementById('mn-plan-start').textContent,end:document.getElementById('mn-plan-end').textContent}));
  check('State '+s,s==='day'?v.title==='Дневная смена'&&!v.hidden&&v.start==='09:00'&&v.end==='18:00':v.hidden&&v.start===''&&v.end==='',v);
 }
 await page.evaluate(()=>document.documentElement.style.fontSize='32px');
 check('Text 200% reflow',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 check('No private or external requests',requests.length===0,requests);
 check('No JS errors',errors.length===0,errors);
}catch(e){errors.push(e.stack);console.log(e.stack)}finally{
 if(browser)await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));
 const report={status:checks.length&&checks.every(c=>c.passed)&&!errors.length?'passed':'needs-fixes',checks:checks.length,passed:checks.filter(c=>c.passed).length,results:checks,errors,requests,productionDataUsed:false,realPhoneTested:false};
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log('V15_RESULT',JSON.stringify({status:report.status,checks:report.checks,passed:report.passed,errors,failed:checks.filter(c=>!c.passed)}));
 if(report.status!=='passed')process.exitCode=1;
}
})();
