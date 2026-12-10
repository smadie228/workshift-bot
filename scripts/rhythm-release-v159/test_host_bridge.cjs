const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const puppeteer=require(process.env.PUPPETEER_MODULE||'puppeteer');
const root=__dirname,src=fs.readFileSync(path.resolve(root,'../../miniapp/app.js'),'utf8');
const code=src.slice(src.indexOf('  function scheduleSheetAllowed(){'),src.indexOf('  function paintAgenda(){'));
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body data-page="home"><main><section id="mn-agenda-extra"><button id="mn-schedule-toggle" aria-expanded="false">Schedule</button></section><button id="home-scene-toggle">Scene</button></main><div id="day-sheet" hidden></div><div id="workspace-sheet" hidden></div><div id="modal" hidden></div><div id="mn-schedule-scrim" data-phase="closed"></div><section id="mn-schedule-content" data-open="false" data-phase="closed" inert><header id="mn-schedule-drag-head">Header</header><button id="mn-schedule-back">Close</button><div id="agenda-days"></div><button id="mn-schedule-close">Close</button></section></body>';
const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html)});
const checks=[],errors=[];
const check=(name,val,detail)=>{checks.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail))};
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 b=await puppeteer.launch({headless:true});
 const p=await b.newPage();p.on('pageerror',e=>errors.push(e.message));
 for(const [version,wrapper,connected] of [['7.6',false,true],['7.7',false,true],['9.1',true,true],['9.1',true,false]]){
  await p.goto(url,{waitUntil:'load'});
  await p.evaluate(({code,version,wrapper,connected})=>{
    const byId=id=>document.getElementById(id),query=s=>document.querySelector(s);
    window.testEvents=[];window.testLock=false;
    const tg={version,BackButton:{show(){},hide(){}}};
    if(wrapper){tg.enableVerticalSwipes=()=>testEvents.push({allow:true,method:'wrapper'});tg.disableVerticalSwipes=()=>testEvents.push({allow:false,method:'wrapper'})}
    window.Telegram={WebView:{postEvent:(name,cb,data)=>testEvents.push({allow:data.allow_vertical_swipe,method:name})}};
    const source='let sessionLocked=false;'+code+'\ninitScheduleDrawer();window.testSetLock=(x)=>{sessionLocked=x;document.body.dataset.sessionLocked=String(x)};window.testDrawer=setScheduleDrawer;';
    eval(source);
    function closeHomeAtmosphere(){}
    function dialogTabStops(el){return [...el.querySelectorAll('button')]}
  },{code,version,wrapper,connected});
  const events=()=>p.evaluate(()=>window.testEvents.slice());
  await new Promise(r=>setTimeout(r,60));
  const first=await events();
  if(version==='7.6'||!connected){check('No event for unsupported or standalone '+version+'/'+connected,first.length===0,first);continue}
  check('Disable native swipe before first drag '+version,first.length===1&&first[0].allow===false&&first[0].method===(wrapper?'wrapper':'web_app_setup_swipe_behavior'),first);
  await p.evaluate(()=>document.body.dataset.page='calendar');await new Promise(r=>setTimeout(r,30));
  check('Restore native gesture outside home '+version,(await events()).at(-1)?.allow===true);
  await p.evaluate(()=>document.body.dataset.page='home');await new Promise(r=>setTimeout(r,30));
  check('Disable on home return '+version,(await events()).at(-1)?.allow===false);
  await p.evaluate(()=>window.testSetLock(true));await new Promise(r=>setTimeout(r,30));
  check('Restore native gesture while locked '+version,(await events()).at(-1)?.allow===true);
  await p.evaluate(()=>window.testSetLock(false));await new Promise(r=>setTimeout(r,30));
  check('Disable on unlock '+version,(await events()).at(-1)?.allow===false);
  await p.evaluate(()=>document.getElementById('day-sheet').hidden=false);await new Promise(r=>setTimeout(r,30));
  check('Restore outside schedule route '+version,(await events()).at(-1)?.allow===true);
  await p.evaluate(()=>document.getElementById('day-sheet').hidden=true);await new Promise(r=>setTimeout(r,30));
  check('Restore schedule swipe on dialog close '+version,(await events()).at(-1)?.allow===false);
 }
 check('No JS exceptions',errors.length===0,errors);
}catch(e){errors.push(e.stack)}finally{
 if(b)await b.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));
 const report={status:checks.length&&checks.every(x=>x.passed)&&!errors.length?'passed':'failed',checks:checks.length,passed:checks.filter(x=>x.passed).length,results:checks,errors,telegramBridgeMocked:true,productionDataUsed:false};
 fs.writeFileSync(path.join(root,'host-bridge-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(report.status!=='passed')process.exitCode=1;
}
})();
