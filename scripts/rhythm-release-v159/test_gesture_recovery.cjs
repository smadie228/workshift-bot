const fs=require('node:fs'),path=require('node:path');
const puppeteer=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {makeServer}=require('./preview_mononoke.cjs');
const server=makeServer(()=> 'night');const checks=[],errors=[];
const check=(name,val,detail)=>{checks.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail))};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 b=await puppeteer.launch({headless:true});const p=await b.newPage();
 p.on('pageerror',e=>errors.push(e.message));await p.setViewport({width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(()=>{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','on');localStorage.setItem('workshift_session_lock_minutes_v1','0')});
 await p.goto(url,{waitUntil:'networkidle0'});
 const snap=()=>p.evaluate(()=>{const s=document.getElementById('mn-schedule-content');return {open:s.dataset.open,phase:s.dataset.phase,height:s.getBoundingClientRect().height,inline:s.style.getPropertyValue('--mn-sheet-height'),inert:s.inert,main:document.querySelector('main').inert}});
 const settle=async(open)=>{await wait(450);const s=await snap();return s.open===String(open)&&s.phase===(open?'open':'closed')&&!s.inline&&s.inert===!open&&s.main===open};
 const drag=async(selector,dy,ending)=>p.evaluate(({selector,dy,ending})=>{
   const el=document.querySelector(selector),r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   const evt=(type,coords)=>new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:51,pointerType:'touch',isPrimary:true,button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:coords});
   el.dispatchEvent(evt('pointerdown',y));window.dispatchEvent(evt('pointermove',y+dy));
   if(ending==='cancel')window.dispatchEvent(evt('pointercancel',y+dy));
   if(ending==='outside')window.dispatchEvent(evt('pointerup',y+dy));
   if(ending==='lost')el.dispatchEvent(evt('lostpointercapture',y+dy));
 },{selector,dy,ending});
 await drag('#mn-schedule-toggle',210,'cancel');check('Opening cancelled restores closed state',await settle(false),await snap());
 await drag('#mn-schedule-toggle',210,'outside');check('Release outside handle opens',await settle(true),await snap());
 await drag('#mn-schedule-close',-230,'cancel');check('Closing cancelled restores open state',await settle(true),await snap());
 await drag('#mn-schedule-close',-230,'outside');check('Release outside moving handle closes',await settle(false),await snap());
 await drag('#mn-schedule-toggle',210,'lost');check('Lost capture resolves opening',await settle(true),await snap());
 await drag('#mn-schedule-close',-230,'lost');check('Lost capture resolves closing',await settle(false),await snap());
 await drag('#mn-schedule-toggle',200,'none');check('Interrupted touch initially tracks',(await snap()).phase==='drag');
 await wait(3000);check('Stale opening gesture recovered',await settle(false),await snap());
 await p.click('#mn-schedule-toggle');check('Tap still works after interruption',await settle(true),await snap());
 await drag('#mn-schedule-close',-190,'none');await wait(3000);check('Stale closing gesture recovered',await settle(true),await snap());
 await p.keyboard.press('Escape');check('Escape restores ordinary interaction',await settle(false),await snap());
 check('No JS errors',errors.length===0,errors);
}catch(e){errors.push(e.stack)}finally{
 if(b)await b.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));
 const report={status:checks.length&&checks.every(x=>x.passed)&&!errors.length?'passed':'failed',checks:checks.length,passed:checks.filter(x=>x.passed).length,results:checks,errors,productionDataUsed:false};fs.writeFileSync(path.join(__dirname,'gesture-recovery-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(report.status!=='passed')process.exitCode=1;
}
})();
