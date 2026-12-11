const fs=require('node:fs'),path=require('node:path');
const pp=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {makeServer}=require('./preview_mononoke.cjs');
const server=makeServer(()=> 'night'),out=path.join(__dirname,'calendar-qa');fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],unexpected=[];
const check=(name,val,detail)=>{checks.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail))};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 b=await pp.launch({headless:true,args:['--disable-extensions','--no-first-run']});const p=await b.newPage();p.setDefaultTimeout(8000);p.setDefaultNavigationTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
 await p.setRequestInterception(true);p.on('request',r=>(r.url().startsWith('data:')||(r.url().startsWith(url)&&!r.url().includes('/api/')))?r.continue():(unexpected.push(r.url()),r.abort()));
 await p.evaluateOnNewDocument(()=>{if(location.protocol==='http:')try{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','off');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch(e){}});
 const ready=async(w,h)=>{await p.setViewport({width:w,height:h,isMobile:w<700,hasTouch:w<700,deviceScaleFactor:1});await p.goto(url+'?tab=calendar',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#calendar-grid button').length>=28);};
 for(const [w,h] of [[320,620],[390,844],[430,800],[1024,850]]){
  await ready(w,h);
  const a=await p.evaluate(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect();const days=[...q('#calendar-grid').querySelectorAll('button')];return{width:innerWidth,scroll:document.documentElement.scrollWidth,days:days.length,columns:getComputedStyle(q('#calendar-grid')).gridTemplateColumns.split(' ').length,kind:[...new Set(days.map(e=>e.dataset.calendarKind))],values:days.every(e=>e.querySelector('.day-value')&&e.querySelector('.mn-calendar-day-mark')),today:days.filter(e=>e.getAttribute('aria-current')==='date').length,tabs:days.filter(e=>e.tabIndex===0).length,heading:r('#page-calendar>.page-heading').width,grid:r('#calendar-grid').width,selected:r('#calendar-open-selected').height,overflow:days.some(e=>e.scrollWidth>e.clientWidth+2)}});
  check('Calendar layout '+w,a.scroll<=w+1&&a.columns===7&&a.days>=28&&!a.overflow,a);
  check('Accurate day states '+w,a.values&&a.today===1&&a.tabs===1&&a.kind.includes('fact')&&a.kind.includes('night')&&a.kind.includes('rest'),a);
  await p.screenshot({path:path.join(out,'month-'+w+'.png')});
  if(w===390)await p.screenshot({path:path.join(out,'full-month-390.png'),fullPage:true});
  await p.$eval('#calendar-open-selected',e=>e.scrollIntoView({block:'center',behavior:'instant'}));await wait(150);
  await p.screenshot({path:path.join(out,'selected-'+w+'.png')});
  await p.click('#calendar-overview>summary');check('Monthly summary opens '+w,await p.$eval('#calendar-overview',e=>e.open)&&await p.$eval('#calendar-counts',e=>e.children.length===3));
  await p.click('#calendar-overview>summary');
  await p.click('#calendar-open-selected');await p.waitForFunction(()=>!document.getElementById('day-sheet').hidden);check('Selected day opens existing editor '+w,true);await p.keyboard.press('Escape');
  await p.waitForFunction(()=>document.getElementById('day-sheet').hidden);
  await p.click('#mode-table');await p.waitForFunction(()=>!document.getElementById('table-panel').hidden);
  check('List mode and money privacy '+w,await p.$eval('#ledger-body',e=>e.children.length>0&&[...e.children].every(r=>r.dataset.calendarKind&&['•••• ₽','—'].includes(r.children[4].textContent))),await p.$eval('#table-summary',e=>e.textContent));
  await p.screenshot({path:path.join(out,'list-'+w+'.png')});
  await p.select('#table-filter','worked');check('List filter works '+w,await p.$eval('#ledger-body',e=>e.children.length===4));
  await p.click('#mode-calendar');await p.waitForFunction(()=>!document.getElementById('calendar-panel').hidden);
  const beforeMonth=await p.$eval('#month-jump',e=>e.value);await p.click('#month-next');await p.waitForFunction(m=>document.getElementById('month-jump').value!==m,{},beforeMonth);check('Month navigation '+w,await p.$eval('#calendar-grid',e=>e.querySelectorAll('button').length>=28)&&await p.$eval('#month-jump',e=>e.value)!==beforeMonth);
  await p.click('#month-today');await p.waitForFunction(()=>document.querySelector('#calendar-grid [aria-current=date]'));
 }
 await ready(390,844);
 check('Selected text contrast',await p.$eval('#calendar-grid button.selected',e=>getComputedStyle(e.querySelector('.day-value')).color==='rgb(232, 247, 255)'));
 await p.click('#calendar-tools>summary');check('Tools disclosure',await p.$eval('#calendar-tools',e=>e.open&&!!e.querySelector('#calendar-jump-date')&&!!e.querySelector('#calendar-export')&&!!e.querySelector('#calendar-recurring')));
 await p.screenshot({path:path.join(out,'tools-390.png')});await p.click('#calendar-tools>summary');
 await p.click('#bulk-toggle');check('Bulk selection enabled',await p.$eval('#bulk-toggle',e=>e.getAttribute('aria-pressed')==='true'));
 await p.click('#calendar-grid button[aria-current=date]');check('Bulk selection keeps mark and action',await p.$eval('#calendar-grid .bulk-picked',e=>!!e.querySelector('.selection-tick')&&e.getAttribute('aria-pressed')==='true'));
 await p.screenshot({path:path.join(out,'bulk-390.png')});
 await p.click('#calendar-grid .bulk-picked');
 await p.click('#bulk-toggle');
 await p.waitForFunction(()=>document.getElementById('bulk-toggle').getAttribute('aria-pressed')==='false');
 check('Bulk draft can be cleared without writes',await p.$eval('#bulk-editor',e=>e.hidden));
 await ready(390,844);await p.click('#theme-switch');await p.screenshot({path:path.join(out,'light-390.png')});check('Light theme available',await p.$eval('body',e=>e.dataset.theme==='light'));
 check('No external API calls',unexpected.length===0,unexpected);check('No JavaScript errors',errors.length===0,errors);
}catch(e){errors.push(e.stack);console.log(e.stack)}finally{
 await b?.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));
 const report={status:checks.length&&checks.every(x=>x.passed)&&!errors.length?'passed':'failed',checks:checks.length,passed:checks.filter(x=>x.passed).length,results:checks,errors,unexpected,productionDataUsed:false};fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks,passed:report.passed,failed:checks.filter(x=>!x.passed),errors}));if(report.status!=='passed')process.exitCode=1;
}
})();