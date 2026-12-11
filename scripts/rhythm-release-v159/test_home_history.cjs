const fs=require('node:fs'),path=require('node:path');
const pp=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {makeServer}=require('./preview_mononoke.cjs');
const server=makeServer(()=> 'night'),out=path.join(__dirname,'home-history-qa');fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],unexpected=[];
const check=(name,val,detail)=>{checks.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail))};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 b=await pp.launch({headless:true,args:['--disable-extensions','--no-first-run']});const p=await b.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(e.message));
 await p.setRequestInterception(true);p.on('request',r=>(r.url().startsWith('data:')||(r.url().startsWith(url)&&!r.url().includes('/api/')))?r.continue():(unexpected.push(r.url()),r.abort()));
 await p.evaluateOnNewDocument(()=>{if(location.protocol==='http:')try{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','off');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch(e){}});
 const ready=async(w,h)=>{await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:1});await p.goto(url,{waitUntil:'networkidle0'});await p.waitForFunction(()=>document.getElementById('home-average-hours')?.textContent!=='—');};
 for(const [w,h] of [[320,620],[390,844],[430,800]]){
  await ready(w,h);
  const a=await p.evaluate(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect();const old=q('.mn-month-hours'),cards=[...q('.mn-month-grid').children].filter(e=>e.getClientRects().length);return{hidden:old.hidden&&old.inert&&getComputedStyle(old).display==='none',visible:cards.length,total:q('#home-hours').textContent,caption:q('#mn-recent-caption').textContent,margin:r('#home-history').top-r('.mn-month-grid').bottom,scroll:document.documentElement.scrollWidth,w:innerWidth,closed:!q('#home-history').open}});
  check('Marked block removed and values preserved '+w,a.hidden&&a.visible===2&&a.total==='36 ч 46 мин',a);
  check('Compact section has no horizontal overflow '+w,a.scroll===w&&a.margin>=0&&a.closed&&a.caption.includes('4'),a);
  await p.$eval('#home-history',e=>e.scrollIntoView({block:'end',behavior:'instant'}));await wait(150);
  await p.screenshot({path:path.join(out,'collapsed-'+w+'.png')});
  await p.click('#home-history>summary');await wait(150);
  await p.$eval('#home-history>button',e=>e.scrollIntoView({block:'end',behavior:'instant'}));await wait(150);
  const rows=await p.$eval('#recent-shifts',e=>[...e.querySelectorAll('.mn-recent-row')].map(r=>({text:r.innerText,money:r.querySelector('.money').textContent,overflow:r.scrollWidth>r.clientWidth+1,height:r.getBoundingClientRect().height})));
  check('Expanded rows usable and money private '+w,rows.length===2&&rows.every(r=>!r.overflow&&r.height>=44&&r.money==='•••• ₽'&&r.text.includes('оплачиваемые часы')),rows);
  await p.screenshot({path:path.join(out,'expanded-'+w+'.png')});
  await p.click('#recent-shifts .mn-recent-row');await p.waitForFunction(()=>!document.getElementById('day-sheet').hidden);
  check('Existing day editor opens '+w,await p.$eval('#day-sheet',e=>!e.hidden));
 }
 await ready(390,844);await p.click('#home-history>summary');
 await p.click('#home-history>button[data-nav]');await p.waitForFunction(()=>document.body.dataset.page==='calendar');
 check('Full list route preserved',await p.$eval('#table-panel',e=>!e.hidden));
 await ready(390,844);
 // Confirm the same money-privacy control updates the new row text.
 await p.evaluate(()=>document.querySelector('[data-money-toggle]').click());
 await p.click('#home-history>summary');
 check('Reveal uses real fixture earnings',await p.$eval('#recent-shifts',e=>[...e.querySelectorAll('.money')].every(x=>x.textContent.includes('₽')&&!x.textContent.includes('••••'))));
 await p.evaluate(()=>document.querySelector('[data-money-toggle]').click());
 check('Conceal restores masking immediately',await p.$eval('#recent-shifts',e=>[...e.querySelectorAll('.money')].every(x=>x.textContent==='•••• ₽')));
 check('No external API calls',unexpected.length===0,unexpected);check('No JavaScript errors',errors.length===0,errors);
}catch(e){errors.push(e.stack);console.log(e.stack)}finally{
 await b?.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));
 const report={status:checks.length&&checks.every(x=>x.passed)&&!errors.length?'passed':'failed',checks:checks.length,passed:checks.filter(x=>x.passed).length,results:checks,errors,unexpected,productionDataUsed:false};fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks,passed:report.passed,failed:checks.filter(x=>!x.passed),errors}));if(report.status!=='passed')process.exitCode=1;
}
})();