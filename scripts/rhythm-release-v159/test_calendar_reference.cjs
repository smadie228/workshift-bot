const fs=require('node:fs'),path=require('node:path');
const pp=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {makeServer}=require('./preview_mononoke.cjs');
const server=makeServer(()=> 'night'),out=path.join(__dirname,'reference-data-qa');fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],unexpected=[];
const check=(name,val,detail)=>{checks.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail))};
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 b=await pp.launch({headless:true,args:['--disable-extensions','--no-first-run']});const p=await b.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
 await p.setRequestInterception(true);p.on('request',r=>(r.url().startsWith('data:')||(r.url().startsWith(url)&&!r.url().includes('/api/')))?r.continue():(unexpected.push(r.url()),r.abort()));
 await p.evaluateOnNewDocument(()=>{if(location.protocol==='http:')try{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','off');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch(e){}});
 const ready=async(w,h)=>{await p.setViewport({width:w,height:h,isMobile:w<700,hasTouch:w<700,deviceScaleFactor:1});await p.goto(url+'?tab=calendar',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#mn-calendar-load .mn-calendar-bar').length>=28);};
 for(const [w,h] of [[320,620],[390,844],[1024,850]]){
 await ready(w,h);
 const v=await p.evaluate(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect();const graph=q('#mn-calendar-load');return {width:innerWidth,scroll:document.documentElement.scrollWidth,board:r('.mn-calendar-board').x,selected:r('#calendar-selection').x,boardBottom:r('.mn-calendar-board').bottom,selectedTop:r('#calendar-selection').top,summary:q('#mn-calendar-summary-copy').innerText,count:q('#mn-calendar-closed').textContent,day:q('#calendar-open-selected').innerText,plan:q('#calendar-open-selected').dataset.calendarKind,barCount:graph.children.length,known:[...graph.children].filter(e=>e.dataset.empty!=='true').length,desc:graph.getAttribute('aria-label'),labels:[...graph.querySelectorAll('.mn-calendar-bar-day')].map(e=>e.textContent),buttons:graph.querySelectorAll('button').length,underlay:getComputedStyle(q('.mn-dock-underlay')).display}});
 check('Correct layout '+w,v.scroll===w&&(w<850?v.selectedTop>=v.boardBottom:v.selected>v.board),v);
 check('Real demo totals '+w,v.count==='4'&&v.summary.includes('36 ч 46 мин')&&v.summary.includes('Выходных по плану'),v);
 check('Real chart values only '+w,v.barCount>=28&&v.known===4&&v.desc.includes('9 ч 39 мин')&&v.buttons===0,v);
 check('No fictitious break '+w,v.day.includes('11 ч 00 мин')&&v.day.includes('Не указан')&&v.day.includes('по плану'),v);
 if(w>=850)check('Desktop content not covered',v.underlay==='none',v);
 await p.click('#mn-calendar-analytics');check('Analytics shortcut '+w,await p.$eval('#mn-calendar-stats',e=>document.activeElement===e));
 await p.screenshot({path:path.join(out,'stats-'+w+'.png')});
 }
 await ready(390,844);
 await p.click('#calendar-grid button[data-calendar-kind=fact]');await p.waitForFunction(()=>!document.getElementById('day-sheet').hidden);await p.keyboard.press('Escape');await p.waitForFunction(()=>document.getElementById('day-sheet').hidden);
 check('Actual selected day uses recorded interval',await p.$eval('#calendar-open-selected',e=>e.innerText.includes('факт')&&e.innerText.includes('Оплачиваемое время')&&e.innerText.includes('30 мин')),await p.$eval('#calendar-open-selected',e=>e.innerText));
 await p.click('#calendar-grid button[data-calendar-kind=rest]');await p.waitForFunction(()=>!document.getElementById('day-sheet').hidden);await p.keyboard.press('Escape');
 await p.waitForFunction(()=>document.getElementById('day-sheet').hidden);
 check('Rest selected without invented shift',await p.$eval('#calendar-open-selected',e=>e.innerText.includes('Выходной')&&!e.innerText.includes('Оплачиваемое время')),await p.$eval('#calendar-open-selected',e=>e.innerText));
 await p.click('#mode-table');await p.click('#mn-calendar-analytics');check('Analytics from list restores month',await p.$eval('#calendar-panel',e=>!e.hidden)&&await p.$eval('#table-panel',e=>e.hidden));
 check('No external API calls',unexpected.length===0,unexpected);check('No JS errors',errors.length===0,errors);
}catch(e){errors.push(e.stack);console.log(e.stack)}finally{await b?.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));const report={status:checks.length&&checks.every(x=>x.passed)&&!errors.length?'passed':'failed',checks:checks.length,passed:checks.filter(x=>x.passed).length,results:checks,errors,unexpected,productionDataUsed:false};fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks,passed:report.passed,failed:checks.filter(x=>!x.passed),errors}));if(report.status!=='passed')process.exitCode=1;}})();