const fs=require('node:fs'),path=require('node:path');
const puppeteer=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {makeServer}=require('./preview_mononoke.cjs');
let scenario='night';const server=makeServer(()=>scenario);
const out=path.join(__dirname,'schedule-visual-qa');fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],unexpected=[];
const check=(name,val,detail)=>{checks.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail))};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 b=await puppeteer.launch({headless:true,args:['--disable-extensions','--no-first-run']});
 const p=await b.newPage();p.setDefaultTimeout(5000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.setRequestInterception(true);
 p.on('request',req=>{if(req.url().includes('/mini/api/')||(req.url().startsWith('http')&&!req.url().startsWith(url))){unexpected.push(req.url());req.abort();}else req.continue()});
 await p.evaluateOnNewDocument(()=>{if(location.protocol==='http:')try{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','off');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch(e){}});
 const ready=async()=>{await p.goto(url,{waitUntil:'networkidle0'});await p.waitForFunction(()=>document.querySelectorAll('.mn-schedule-card[data-history=false]').length===7&&document.querySelectorAll('.mn-schedule-card[data-history=true]').length===7);await p.click('#mn-schedule-toggle');await p.waitForFunction(()=>document.getElementById('mn-schedule-content').dataset.open==='true');await wait(400)};
 const snap=()=>p.evaluate(()=>{
  const t=document.querySelector('#mn-schedule-track'),c=t.querySelector('[data-selected=true]'),p=document.getElementById('mn-schedule-content'),s=document.getElementById('mn-schedule-scroll'),list=document.getElementById('agenda-days');
  const tr=t.getBoundingClientRect(),cr=c?.getBoundingClientRect();
  return {w:innerWidth,docWidth:document.documentElement.scrollWidth,open:p.dataset.open,mode:p.dataset.scheduleMode,count:t.querySelectorAll('[data-history=false]').length,past:t.querySelectorAll('[data-history=true]').length,selected:[...t.querySelectorAll('[data-history=false]')].indexOf(c),kind:c?.dataset.kind,date:c?.dataset.day,time:c?.querySelector('.mn-schedule-card-time')?.textContent,note:c?.querySelector('.mn-schedule-card-note')?.textContent,rows:list.children.length,shown:[...list.children].filter(x=>!x.hidden).length,centerError:cr?Math.abs(cr.left+cr.width/2-tr.left-tr.width/2):null,left:t.scrollLeft,trackW:t.clientWidth,trackScroll:t.scrollWidth,scrollH:s.scrollHeight,scrollY:s.scrollTop,clientH:s.clientHeight,mainInert:document.querySelector('main').inert,theme:document.body.dataset.theme,scene:document.body.dataset.homeScene};
 });
 const pick=async n=>{await p.click('#mn-schedule-dots button:nth-child('+(n+1)+')');await wait(300);return snap()};
 for(const w of [320,390,430]){
  await p.setViewport({width:w,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});await ready();
  let s=await snap();
  check('Seven real day slots / '+w,s.count===7&&s.past===7&&s.rows===7&&s.shown===6&&s.selected===0,s);
  check('First card centered without global overflow / '+w,s.centerError<2&&s.docWidth<=w+1&&s.trackScroll>s.trackW,s);
  check('Correct night timing / '+w,s.kind==='night'&&s.time==='21:00 — 08:00'&&s.note==='+1 день',s);
  check('Independent modal / '+w,s.open==='true'&&s.mainInert);
  await p.screenshot({path:path.join(out,'day-'+w+'.png')});
  s=await pick(2);check('Off-day has no invented time / '+w,s.selected===2&&s.kind==='off'&&s.time==='Выходной'&&s.centerError<2,s);
  if(w===390)await p.screenshot({path:path.join(out,'off-day-390.png')});
  await p.click('#mn-schedule-next');await wait(250);s=await snap();
  check('Next day and unspecified state / '+w,s.selected===3&&s.kind==='unset'&&s.time==='План не задан'&&s.centerError<2,s);
  await p.click('#mn-schedule-prev');await wait(250);check('Previous card / '+w,(await snap()).selected===2);
  s=await pick(6);check('Last card centered / '+w,s.selected===6&&s.centerError<2&&await p.$eval('#mn-schedule-next',e=>e.disabled),s);
  await p.click('#mn-schedule-mode-week');s=await snap();check('Week shows all seven / '+w,s.mode==='week'&&s.shown===7&&await p.$eval('#mn-schedule-carousel',e=>e.hidden),s);
  if(w===390)await p.screenshot({path:path.join(out,'week-390.png')});
  await p.click('#mn-schedule-mode-day');await wait(250);s=await snap();check('Day mode restores selected card / '+w,s.mode==='day'&&s.selected===6&&s.shown===6&&s.centerError<2,s);
  await p.keyboard.press('Escape');await p.waitForFunction(()=>document.getElementById('mn-schedule-content').dataset.open==='false');await wait(100);
  await p.click('#mn-schedule-toggle');await wait(400);s=await snap();check('Reopen returns to today / '+w,s.selected===0&&s.mode==='day',s);
 }
 await p.setViewport({width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});await ready();
 async function swipe(dx,dy,sel){
  const c=await p.createCDPSession();const r=await p.$eval(sel,e=>{const b=e.getBoundingClientRect();return {x:b.x+b.width*.5,y:b.y+b.height*.43}});
  const point=(x,y)=>[{x,y,id:1,radiusX:4,radiusY:4,force:1}];
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(r.x,r.y)});
  for(let i=1;i<=12;i++){await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point(r.x+dx*i/12,r.y+dy*i/12)});await wait(25)}
  await wait(70);await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();await wait(750);
 }
 await swipe(-245,0,'#mn-schedule-track');let s=await snap();
 check('Real touch swipe changes selected card',s.selected===1&&s.open==='true'&&s.mode==='day'&&s.centerError<3,s);
 await p.screenshot({path:path.join(out,'swiped-390.png')});
 await swipe(245,0,'#mn-schedule-track');s=await snap();check('Reverse touch swipe returns to first',s.selected===0&&s.open==='true',s);
 await swipe(0,-195,'#mn-schedule-track');s=await snap();check('Vertical scroll over carousel is not a close gesture',s.open==='true'&&s.selected===0&&s.scrollY>30,s);
 await p.$eval('#mn-schedule-scroll',e=>e.scrollTop=0);
 await p.click('#mn-schedule-mode-month');await p.waitForFunction(()=>document.body.dataset.page==='calendar');
 check('Month opens existing calendar and closes sheet',await p.evaluate(()=>document.getElementById('mn-schedule-content').inert&&!document.getElementById('calendar-panel').hidden));
 await ready();await p.click('#mn-schedule-track .mn-schedule-card[data-selected=true]');await p.waitForFunction(()=>!document.getElementById('day-sheet').hidden);
 check('Selected card opens existing day editor',await p.evaluate(()=>document.body.dataset.page==='calendar'&&document.getElementById('mn-schedule-content').inert));
 for(const name of ['day','off','idle','completed']){
  scenario=name;await ready();s=await snap();
  const expected={day:['day','09:00 — 18:00'],off:['off','Выходной'],idle:['unset','План не задан'],completed:['worked','Смена завершена']}[name];
  check('Scenario '+name,s.kind===expected[0]&&s.time===expected[1],s);
 }
 scenario='night';await ready();await p.keyboard.press('Escape');await wait(100);
 await p.click('#home-scene-toggle');await p.click('#home-scene-panel button[data-home-scene=forest]');
 await p.click('#mn-schedule-toggle');await wait(400);
 check('Forest atmosphere preserved',(await snap()).scene==='forest');
 await p.screenshot({path:path.join(out,'forest-390.png')});
 await p.keyboard.press('Escape');await wait(100);await p.click('#theme-switch');await p.click('#mn-schedule-toggle');await wait(400);
 check('Light mode remains available',(await snap()).theme==='light');
 await p.screenshot({path:path.join(out,'light-390.png')});
 check('No private or external requests',unexpected.length===0,unexpected);
 check('No JavaScript errors',errors.length===0,errors);
}catch(e){errors.push(e.stack);console.log(e.stack)}finally{
 if(b)await b.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));
 const report={status:checks.length&&checks.every(x=>x.passed)&&!errors.length?'passed':'failed',checks:checks.length,passed:checks.filter(x=>x.passed).length,results:checks,errors,unexpected,productionDataUsed:false};fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks,passed:report.passed,failed:checks.filter(x=>!x.passed),errors}));if(report.status!=='passed')process.exitCode=1;
}
})();