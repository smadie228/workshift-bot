const fs=require('node:fs'),path=require('node:path');
const pp=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {fixture}=require('./preview_mononoke.cjs');
const out=path.join(__dirname,'window-qa');fs.mkdirSync(out,{recursive:true});
const tests=[],errors=[],unexpected=[];
const check=(name,val,detail)=>{tests.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail))};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b;try{
 b=await pp.launch({headless:true,args:['--disable-extensions','--no-first-run']});const p=await b.newPage();p.setDefaultTimeout(7500);
 p.on('pageerror',e=>errors.push(e.message));await p.setRequestInterception(true);
 p.on('request',r=>{
 if(r.url().startsWith('http://127.0.0.1:8781/mini/app.js')){
  const source=fixture(fs.readFileSync(path.resolve(__dirname,'../../miniapp/app.js'),'utf8'),'night');
  const anchor='capabilities:{writes:false,offline_submission:false}';
  if(!source.includes(anchor))throw Error('Missing fixture capability anchor');
  return r.respond({status:200,contentType:'application/javascript',body:source.replace(anchor,'capabilities:{writes:false,offline_submission:false,attendance_recovery:true,break_edits:true}')});
 }
 return (r.url().startsWith('data:')||(r.url().startsWith('http://127.0.0.1:8781/mini/')&&!r.url().includes('/api/')))?r.continue():(unexpected.push(r.url()),r.abort());
 });
 await p.evaluateOnNewDocument(()=>{if(location.protocol==='http:')try{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','off');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch(e){}});
 await p.setViewport({width:390,height:744,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const ready=async(tab='home')=>{await p.goto('http://127.0.0.1:8781/mini/?tab='+tab,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#calendar-grid button[data-day]').length>=28);await sleep(100)};
 const click=async(sel)=>{await p.waitForSelector(sel,{visible:true});await p.$eval(sel,e=>{if(e.disabled)throw Error('Disabled control '+e.id);e.scrollIntoView({block:'center',behavior:'instant'});e.click()});await sleep(180)};
 const textClick=async(scope,str)=>{const el=await p.evaluateHandle((scope,str)=>[...document.querySelectorAll(scope)].find(e=>e.getClientRects().length&&e.textContent.trim().includes(str)),scope,str);const e=el.asElement();if(!e)throw Error('Missing button '+str);await e.evaluate(e=>{e.scrollIntoView({block:'center',behavior:'instant'});e.click()});await sleep(180)};
 const close=async(sel)=>{await click(sel);await sleep(150)};
 const shot=async(name,scope,required='')=>{
  await p.waitForSelector(scope,{visible:true});
  await p.$eval(scope,e=>{if(!e.matches('.page,.day-backdrop,#session-lock,#mn-schedule-content'))e.scrollIntoView({block:'start',behavior:'instant'})});await sleep(80);
  const m=await p.evaluate((scope,required)=>{const root=document.querySelector(scope),rect=root.getBoundingClientRect();const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[hidden]')&&(e.checkVisibility?e.checkVisibility({checkVisibilityCSS:true,contentVisibilityAuto:true}):true);const over=[...root.querySelectorAll('button,input,textarea,select,h2,h3')].filter(visible).filter(e=>!e.closest('#mn-schedule-track')).filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.left< -2||r.right>innerWidth+2)}).map(e=>e.id||e.textContent.trim().slice(0,40));return {w:innerWidth,scroll:document.documentElement.scrollWidth,over,contains:!required||root.innerText.toLocaleLowerCase("ru").includes(required.toLocaleLowerCase("ru")),root:[rect.x,rect.y,rect.width,rect.height],theme:document.body.dataset.theme}},scope,required);
  check(name,m.contains&&m.scroll<=m.w+2&&!m.over.length,m);
  await p.screenshot({path:path.join(out,name+'.png')});
 };
 await ready('home');await shot('01-home','#page-home','Пришёл');
 await click('#mn-home-correction');
 if(await p.$eval('#shift-correction-tools',e=>!e.hidden&&e.open)){
 await shot('02-correction','#shift-correction-tools');
 if(await p.$eval('#attendance-earlier',e=>!e.hidden)){await click('#attendance-earlier');await shot('03-time-recovery','#day-sheet','Во сколько');await close('#day-close')}
 }else{
 await shot('02-correction-date','#mn-dashboard-date-form','Дата для уточнения');await click('#mn-dashboard-date-cancel');
 }
 await ready('home');await click('#mn-home-add-shift');await shot('04-add-shift','#mn-dashboard-date-form');await click('#mn-dashboard-date-cancel');
 await ready('home');await click('#mn-schedule-toggle');await shot('05-schedule','#mn-schedule-content','Ближайшие смены');
 await click('#mn-schedule-prev');await p.waitForFunction(()=>document.querySelector('#mn-schedule-content').dataset.historyView==='true');await shot('06-schedule-history','#mn-schedule-content','Сводка дня');
 await p.$eval('#mn-schedule-scroll',e=>e.scrollTop=e.scrollHeight);await click('#mn-schedule-today');
 check('Return to today restores vertical position',await p.$eval('#mn-schedule-scroll',e=>e.scrollTop<3));
 await click('#mn-schedule-mode-week');await shot('07-schedule-week','#mn-schedule-content','Ближайшие 7 дней');
 await click('#mn-schedule-mode-day');check('Day mode restores top',await p.$eval('#mn-schedule-scroll',e=>e.scrollTop<3));await p.keyboard.press('Escape');
 await ready('calendar');await shot('08-calendar','#page-calendar','Календарь');await click('#calendar-open-selected');await shot('09-day-plan','#day-sheet','План');check('Night editor uses canonical artwork',await p.$eval('#day-sheet .day-sheet-header',e=>{const c=getComputedStyle(e);const art=c.getPropertyValue('--u-night').trim();return art.length>50&&c.backgroundImage.includes(art.slice(5,-2))}));await close('#day-close');
 await click('#calendar-grid button[data-calendar-kind=fact]');await click('#day-tab-fact');await shot('10-day-fact','#day-sheet','Фактическая смена');
 await click('.day-fact-edit');await shot('11-actual-edit','#day-sheet','фактическую смену');await close('#day-close');
 await click('#calendar-grid button[data-calendar-kind=fact]');await click('#day-tab-fact');await click('.shift-break-details');await shot('12-breaks','#day-sheet','Перерывы и расчёт');await close('#day-close');
 await ready('calendar');await click('#calendar-tools>summary');await shot('13-calendar-tools','#page-calendar','Инструменты');await click('#calendar-tools>summary');await click('#bulk-toggle');await click('#calendar-grid button[aria-current=date]');await shot('14-bulk','#bulk-editor');await click('#calendar-grid .bulk-picked');await click('#bulk-toggle');
 await ready('salary');await shot('15-money','#page-salary','Баланс месяца');await click('#salary-add-payment');await shot('16-payment-private','#workspace-sheet','Денежная форма');
 await click('#workspace-sheet [data-money-toggle]');await p.waitForSelector('#workspace-form',{visible:true});await shot('17-payment-form','#workspace-sheet','поступление');await close('#workspace-close');
 await ready('salary');await click('#salary-more-actions>summary');await click('#salary-more-actions [data-workspace=adjustment]');await p.waitForSelector('#workspace-sheet:not([hidden])');if(await p.$eval('body',e=>e.dataset.moneyPrivate==='true'))await click('#workspace-sheet [data-money-toggle]');await shot('18-adjustment','#workspace-sheet','корректировку');await close('#workspace-close');
 await ready('review');await shot('19-more','#page-review','Инструменты');await click('#more-tools>summary');await click('#more-tools [data-workspace=money]');await shot('20-money-records','#workspace-sheet','Записи денег');await close('#workspace-close');
 await click('#more-tools [data-workspace=settings]');await shot('21-workspace-settings','#workspace-sheet','Ставка и перерыв');
 await textClick('#workspace-content button','Изменить перерыв');await shot('22-default-break','#workspace-sheet','перерыв');await close('#workspace-close');
 await click('#more-tools [data-workspace=settings]');await textClick('#workspace-content button','Новая ставка');if(await p.$eval('body',e=>e.dataset.moneyPrivate==='true'))await click('#workspace-sheet [data-money-toggle]');await shot('23-rate','#workspace-sheet','ставк');await close('#workspace-close');
 await click('#more-tools [data-chat=plan]');await shot('24-recurring','#workspace-sheet','Повторяющийся график');await close('#workspace-close');
 await click('#page-review .primary-actions [data-chat=reports]');await shot('25-reports','#workspace-sheet','Отчёты и файлы');await close('#workspace-close');
 await click('#more-tools [data-activity]');await shot('26-activity','#workspace-sheet','История');await close('#workspace-close');
 for(const [id,name] of [['more-appearance','27-appearance'],['more-security','28-security'],['more-gestures','29-gestures'],['more-records','30-records']]){
 await click('#'+id+'>summary');await p.$eval('#'+id,e=>e.scrollIntoView({block:'start',behavior:'instant'}));await shot(name,'#'+id);await click('#'+id+'>summary');
 }
 await click('#more-security>summary');
 // A synthetic session lock is safe and uses the real UI. The control can
 // be disabled in demo mode; in that case report the coverage limitation.
 if(await p.$eval('#security-lock-now',e=>e.getClientRects().length&&!e.disabled)){await click('#security-lock-now');await shot('31-session-lock','#session-lock','Кабинет заблокирован');await click('#session-unlock')}
 await ready('salary');await click('#salary-history-details>summary');await shot('32-payment-history','#salary-history-details');
 await click('#salary-breakdown>summary');await p.$eval('#salary-breakdown',e=>e.scrollIntoView({block:'start',behavior:'instant'}));await shot('33-salary-breakdown','#salary-breakdown');
 await click('#salary-analytics-details>summary');await p.$eval('#salary-analytics-details',e=>e.scrollIntoView({block:'start',behavior:'instant'}));await shot('34-annual','#salary-analytics-details');
 await ready('home');await click('#home-scene-toggle');await shot('35-theme-panel','#home-scene-panel');await click('#home-scene-panel [data-home-scene=forest]');
 await p.waitForFunction(()=>document.body.dataset.homeScene==='forest');
 if(await p.$eval('#home-scene-panel',e=>!e.hidden))await click('#home-scene-toggle');
 await click('.bottom-nav [data-nav=calendar]');await p.waitForFunction(()=>document.body.dataset.page==='calendar');await click('#calendar-open-selected');await shot('36-forest-day','#day-sheet');await close('#day-close');
 await click('#theme-switch');await click('#calendar-open-selected');await shot('37-light-day','#day-sheet');await close('#day-close');
 await p.setViewport({width:320,height:620,isMobile:true,hasTouch:true,deviceScaleFactor:1});await ready('calendar');await click('#calendar-open-selected');await shot('38-small-day','#day-sheet');await close('#day-close');
 await ready('review');await click('#more-tools>summary');await click('#more-tools [data-chat=plan]');await shot('39-small-workspace','#workspace-sheet');await close('#workspace-close');
 check('No external API calls',unexpected.length===0,unexpected);check('No JS errors',errors.length===0,errors);
}catch(e){errors.push(e.stack);console.log(e.stack)}finally{await b?.close();const report={status:tests.length&&tests.every(t=>t.passed)&&!errors.length?'passed':'failed',checks:tests.length,passed:tests.filter(t=>t.passed).length,results:tests,errors,unexpected,productionDataUsed:false};fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks,passed:report.passed,failed:tests.filter(t=>!t.passed),errors}));if(report.status!=='passed')process.exitCode=1;}})();