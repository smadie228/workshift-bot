const fs=require('node:fs'),path=require('node:path');
const puppeteer=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {makeServer}=require('./preview_mononoke.cjs');
const server=makeServer(()=> 'night'),out=path.join(__dirname,'dashboard-qa');fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],unexpected=[];
const check=(name,val,detail)=>{checks.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail))};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 b=await puppeteer.launch({headless:true});const p=await b.newPage();p.setDefaultTimeout(5000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.setRequestInterception(true);
 p.on('request',req=>{if(req.url().includes('/mini/api/')||(req.url().startsWith('http')&&!req.url().startsWith(url))){unexpected.push(req.url());req.abort();}else req.continue()});
 await p.evaluateOnNewDocument(()=>{if(location.protocol==='http:')try{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','off');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch(e){}});
 const ready=async()=>{await p.goto(url,{waitUntil:'networkidle0'});await p.waitForFunction(()=>document.getElementById('home-average-hours')?.textContent!=='—');};
 for(const w of [320,390,430]){
  await p.setViewport({width:w,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});await ready();
  const g=await p.evaluate(()=>{const q=s=>document.querySelector(s),r=s=>{let b=q(s).getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}};return {w:innerWidth,scroll:document.documentElement.scrollWidth,hours:q('#home-hours').textContent,shifts:q('#home-shifts').textContent,average:q('#home-average-hours').textContent,trend:q('#home-average-trend').textContent,money:q('#home-money').textContent,toolbar:r('.mn-dashboard-toolrow'),left:r('.mn-month-hours'),right:r('.mn-month-money'),averageCard:r('.mn-month-average'),history:r('#home-history'),formHidden:q('#mn-dashboard-date-form').hidden,hasCorrection:q('#mn-home-correction')!==null}});
  check('Layout / '+w,g.scroll<=w+1&&g.left.h===0&&Math.abs(g.right.y-g.averageCard.y)<2&&Math.abs(g.right.w-g.averageCard.w)<2&&g.averageCard.x>g.right.x,g);
  check('Computed average and no invented trend / '+w,g.hours==='36 ч 46 мин'&&g.shifts.includes('4')&&g.average==='≈ 9 ч 12 мин'&&g.trend==='По закрытым сменам',g);
  check('Money private by default / '+w,g.money==='•••• ₽');
  check('Toolbar closed by default / '+w,g.formHidden&&g.hasCorrection);
  await p.evaluate(()=>document.querySelector('.mn-dashboard-tools').scrollIntoView({block:'start',behavior:'instant'}));await wait(250);
  await p.screenshot({path:path.join(out,'lower-'+w+'.png')});
  if(w===390)await p.screenshot({path:path.join(out,'full-390.png'),fullPage:true});
 }
 await p.setViewport({width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});await ready();
 await p.click('#mn-home-add-shift');check('Add shift opens date selection',await p.$eval('#mn-dashboard-date-form',e=>!e.hidden));
 check('Date restricted to today or past',await p.$eval('#mn-dashboard-date',e=>e.value===e.max&&e.max.length===10));
 await p.click('#mn-dashboard-date-cancel');check('Cancel does not navigate',await p.$eval('#mn-dashboard-date-form',e=>e.hidden)&&await p.$eval('body',e=>e.dataset.page==='home'));
 await p.click('#mn-home-correction');check('Correction opens existing tools or date selection',await p.evaluate(()=>!document.getElementById('mn-dashboard-date-form').hidden||document.getElementById('shift-correction-tools').open));
 await ready();await p.click('#mn-home-add-shift');await p.click('#mn-dashboard-date-submit');
 await p.waitForFunction(()=>!document.getElementById('day-sheet').hidden);
 check('Add shift routes into existing day editor',await p.$eval('body',e=>e.dataset.page==='calendar'));
 check('Existing fact action or editor visible',await p.evaluate(()=>document.getElementById('actual-form')!==null||document.getElementById('day-details').dataset.panel==='fact'));
 check('No write when opening editor',unexpected.length===0,unexpected);
 await ready();await p.click('#mn-home-analytics');await p.waitForFunction(()=>document.body.dataset.page==='salary');
 check('Analytics opens salary section',await p.$eval('body',e=>e.dataset.page==='salary'));
 check('Analytics does not reveal amounts',await p.$eval('body',e=>e.dataset.moneyPrivate==='true'));
 await ready();await p.click('#home-history>summary');check('History opens',await p.$eval('#home-history',e=>e.open));
 check('History contains actual sample rows',await p.$eval('#recent-shifts',e=>e.querySelectorAll('.shift-row').length===2));
 check('History amounts remain concealed',await p.$eval('#recent-shifts',e=>Array.from(e.querySelectorAll('.money')).every(n=>n.textContent==='•••• ₽')));
 check('History has readable shift details',await p.$eval('#recent-shifts',e=>[...e.querySelectorAll('.shift-row')].every(x=>x.querySelector('.mn-recent-date')&&x.querySelector('.mn-recent-hours'))));
 await p.screenshot({path:path.join(out,'history-open.png')});
 await p.click('#theme-switch');await p.screenshot({path:path.join(out,'light.png')});
 check('Theme switch still works',await p.$eval('body',e=>e.dataset.theme==='light'));
 check('No JavaScript errors',errors.length===0,errors);check('No external API calls',unexpected.length===0,unexpected);
}catch(e){errors.push(e.stack);console.log(e.stack)}finally{
 if(b)await b.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));
 const report={status:checks.length&&checks.every(x=>x.passed)&&!errors.length?'passed':'failed',checks:checks.length,passed:checks.filter(x=>x.passed).length,results:checks,errors,unexpected,productionDataUsed:false};fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks,passed:report.passed,failed:checks.filter(x=>!x.passed),errors}));if(report.status!=='passed')process.exitCode=1;
}
})();