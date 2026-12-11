const fs=require('node:fs'),path=require('node:path');
const puppeteer=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {makeServer}=require('./preview_mononoke.cjs');
const server=makeServer(()=> 'night'),out=path.join(__dirname,'sheet-qa');
fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],unexpected=[];
function check(name,ok,detail){checks.push({name,passed:!!ok,detail});if(!ok)console.log('FAIL',name,JSON.stringify(detail))}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 b=await puppeteer.launch({headless:true,args:['--disable-extensions','--no-first-run']});
 const p=await b.newPage();p.setDefaultTimeout(5000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.setRequestInterception(true);
 p.on('request',req=>{if(req.url().includes('/mini/api/')||(req.url().startsWith('http')&&!req.url().startsWith(url))){unexpected.push(req.url());req.abort();}else req.continue()});
 await p.evaluateOnNewDocument(()=>{if(location.protocol==='http:')try{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','on');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch(e){}});
 const ready=async()=>{await p.goto(url,{waitUntil:'networkidle0'});await p.waitForFunction(()=>document.getElementById('home-hours').textContent!=='—');await p.evaluate(()=>scrollTo(0,0));};
 const geom=()=>p.evaluate(()=>{const t=document.getElementById('mn-schedule-toggle'),d=document.getElementById('mn-agenda-extra'),c=document.getElementById('mn-schedule-content'),m=document.querySelector('.masthead'),a=document.getElementById('agenda-days'),content=document.getElementById('mn-schedule-scroll'),s=document.getElementById('mn-schedule-scrim');return {width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollWidth,open:t.getAttribute('aria-expanded'),phase:c.dataset.phase,inert:c.inert,mainInert:document.querySelector('main').inert,panelH:c.getBoundingClientRect().height,headerY:m.getBoundingClientRect().top,dockY:d.getBoundingClientRect().top,rows:a.children.length,duplicate:document.querySelectorAll('#agenda-days').length,top:!document.querySelector('#page-home #mn-agenda-extra'),scrim:Number(getComputedStyle(s).opacity),listHeight:content.clientHeight,listScroll:content.scrollHeight,scrollY:scrollY,focus:document.activeElement?.id}});
 const state=async(wanted)=>{await p.waitForFunction(v=>document.getElementById('mn-schedule-toggle').getAttribute('aria-expanded')===v,{},String(wanted));await wait(400)};
 async function drag(sel,dy,dx=0,{hold=150,mid=null,cancel=false}={}){
  const c=await p.createCDPSession();
  const r=await p.$eval(sel,e=>{const r=e.getBoundingClientRect();return {x:r.x+r.width*.5,y:r.y+r.height*.5}});
  const point=(x,y)=>[{x,y,id:1,radiusX:3,radiusY:3,force:1}];
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(r.x,r.y)});
  let first=null,second=null;
  for(let i=1;i<=8;i++){
   await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point(r.x+dx*i/8,r.y+dy*i/8)});
   await wait(35);
   if(i===3){first=await geom()}
   if(i===6){second=await geom();if(mid)await p.screenshot({path:path.join(out,mid)})}
  }
  await wait(hold);
  await c.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
  await c.detach();await wait(420);return {first,second,after:await geom()};
 }
 for(const w of [320,390,430]){
  await p.setViewport({width:w,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});await ready();
  let a=await geom();
  check('Closed / '+w,a.open==='false'&&a.inert&&!a.mainInert&&a.panelH<2&&a.rows===7&&a.duplicate===1&&a.top&&a.scroll<=w+1,a);
  if(w===390)await p.screenshot({path:path.join(out,'01-closed.png')});
  let short=await drag('#mn-schedule-toggle',60,0);
  check('Short drag cancels / '+w,short.first.phase==='drag'&&short.after.open==='false'&&short.after.panelH<2,short);
  let long=await drag('#mn-schedule-toggle',270,0,{mid:w===390?'02-during.png':null});
  check('Follows finger / '+w,long.first.phase==='drag'&&long.second.phase==='drag'&&long.second.panelH-long.first.panelH>65&&long.first.panelH>50&&long.second.scrim>long.first.scrim,long);
  check('Full sheet / '+w,long.after.open==='true'&&!long.after.inert&&long.after.mainInert&&long.after.panelH>=long.after.height-15&&long.after.scroll<=w+1,long.after);
  check('Main does not reflow / '+w,Math.abs(long.after.headerY-a.headerY)<1&&Math.abs(long.first.headerY-a.headerY)<1,long.after);
  if(w===390)await p.screenshot({path:path.join(out,'03-open.png')});
  let close=await drag('#mn-schedule-close',-260,0,{mid:w===390?'04-closing.png':null});
  check('Reverse drag follows finger / '+w,close.first.phase==='drag'&&close.second.panelH<close.first.panelH-65,close);
  check('Up swipe closes / '+w,close.after.open==='false'&&close.after.inert&&!close.after.mainInert&&close.after.panelH<2,close.after);
  let horizontal=await drag('#mn-schedule-toggle',10,40);
  check('Horizontal ignored / '+w,horizontal.after.open==='false'&&horizontal.after.panelH<2,horizontal.after);
  await p.click('#mn-schedule-toggle');await state(true);check('Tap opens / '+w,true);
  await p.click('#mn-schedule-back');await state(false);check('Back closes / '+w,(await geom()).focus==='mn-schedule-toggle');
 }
 await p.setViewport({width:390,height:620,deviceScaleFactor:1,isMobile:true,hasTouch:true});await ready();
 await p.click('#mn-schedule-toggle');await state(true);
 const list=await geom();check('Internal list can scroll',list.listScroll>list.listHeight&&list.listHeight>100,list);
 await p.$eval('#mn-schedule-scroll',e=>e.scrollTop=e.scrollHeight);
 check('Scrolling list preserves open sheet',await p.$eval('#mn-schedule-scroll',e=>e.scrollTop>0)&& (await geom()).open==='true');
 await p.keyboard.press('Escape');await state(false);check('Escape restores focus',(await geom()).focus==='mn-schedule-toggle');
 await p.click('#mn-schedule-toggle');await state(true);
 await p.click('#agenda-days .agenda-day:not([hidden])');await p.waitForFunction(()=>!document.getElementById('day-sheet').hidden);
 check('Existing day editor',await p.$eval('body',e=>e.dataset.page==='calendar'));
 check('Drawer closes on navigation',await p.$eval('#mn-schedule-content',e=>e.dataset.open==='false'&&e.inert));
 await p.keyboard.press('Escape');await p.click('.bottom-nav [data-nav=home]');await p.evaluate(()=>scrollTo(0,0));await state(false);
 await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await p.click('#mn-schedule-toggle');await state(true);
 check('Reduced motion respected',await p.$eval('#mn-schedule-content',e=>getComputedStyle(e).transitionDuration.split(',').every(x=>parseFloat(x)===0)));
 await p.keyboard.press('Escape');await state(false);
 await p.click('#theme-switch');await p.click('#mn-schedule-toggle');await state(true);
 check('Light mode works',await p.$eval('body',e=>e.dataset.theme==='light'));
 await p.screenshot({path:path.join(out,'05-light.png')});
 await p.keyboard.press('Escape');await state(false);
 check('No private or external requests',unexpected.length===0,unexpected);
 check('No JavaScript errors',errors.length===0,errors);
}catch(e){errors.push(e.stack);console.log(e.stack)}finally{
 if(b)await b.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));
 const report={status:checks.length&&checks.every(c=>c.passed)&&!errors.length?'passed':'needs-fixes',checks:checks.length,passed:checks.filter(c=>c.passed).length,results:checks,errors,unexpected,productionDataUsed:false,physicalPrototypeTested:false};
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log('TOP_SHEET_RESULT',JSON.stringify({status:report.status,checks:report.checks,passed:report.passed,failed:checks.filter(c=>!c.passed),errors}));if(report.status!=='passed')process.exitCode=1;
}
})();
