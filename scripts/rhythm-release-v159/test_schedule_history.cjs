const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const pp=require(process.env.PUPPETEER_MODULE||'puppeteer');
const {makeServer,fixture}=require('./preview_mononoke.cjs');
const source=fixture(fs.readFileSync(path.resolve(__dirname,'../../miniapp/app.js'),'utf8'),'night');
const start=source.indexOf('  function demoAgenda(){'),end=source.indexOf('  function text(id,value)',start);
if(start<0||end<0)throw Error('Missing fixture functions');
const realToday=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const month=realToday.slice(0,7),today=month+'-03';
const offset=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const prevMonth=offset(today,-3).slice(0,7),priorDay=offset(today,-3);
const ctx={Date,moscowDay:()=>today,pad:n=>String(n).padStart(2,'0')};vm.createContext(ctx);
vm.runInContext(source.slice(start,end),ctx);
const makeState=m=>{
 const d=ctx.demoState(m),last=new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).getUTCDate();
 const row=(date,status,records=[],plan=null)=>({day:date,weekday:'',weekend:false,status,status_label:({worked:'Смена завершена',actual_off:'Фактически выходной',off:'Выходной',missing:'Нет отметки',empty:'Нет записи',planned:'По графику',open:'Смена идёт'})[status],records,plan,actual_off:status==='actual_off',archived_shifts:0,plan_gross_hours:null,plan_hours:null,plan_pay:null,future_plan:false,closed_shifts:records.filter(x=>x.end).length,open:status==='open',hours:records.length?records.reduce((a,x)=>a+x.hours,0):status==='actual_off'?0:null,earnings:records.length?records.reduce((a,x)=>a+x.earnings,0):status==='actual_off'?0:null,gross_hours:records.length?records.reduce((a,x)=>a+x.gross_hours,0):null,break_minutes:records.length?records.reduce((a,x)=>a+x.break_minutes,0):null,office_hours:null,delta_hours:null,comparison:'office_missing',comparison_label:'Нет табеля',cumulative_earned:0});
 const record=(date,id,start,end,hours,earnings,minutes,next=false)=>({day:date,id,start,end,start_iso:date+'T'+start+':00+03:00',end_iso:(next?offset(date,1):date)+'T'+end+':00+03:00',next_day:next,hours,earnings,gross_hours:hours+minutes/60,break_minutes:minutes,source:'manual',rate:300,revision:'fixture'});
 const past=offset(today,-1),records=[];
 if(m===month)records.push(record(past,101,'21:00','08:00',10.5,3150,30,true));
 if(m===prevMonth){records.push(record(priorDay,201,'09:00','13:00',4,1200,0));records.push(record(priorDay,202,'14:00','18:30',4,1200,30));}
 const ledger=[];
 for(let i=1;i<=last;i++){
  const date=m+'-'+String(i).padStart(2,'0'),rr=records.filter(x=>x.day===date);
  let plan=d.agenda.days.find(x=>x.day===date)?.plan||null;
  if(date===past)plan={day:date,status:'shift',start:'21:00',end:'08:00',source:'manual'};
  if(date===offset(today,-2))plan={day:date,status:'shift',start:'21:00',end:'08:00',source:'manual'};
  let status=rr.length?'worked':date===offset(today,-2)?'missing':plan?.status==='off'?'off':plan?'planned':'empty';
  if(date===offset(today,-4))status='actual_off';
  const rrw=row(date,status,rr,plan);
  if(date===past){rrw.office_hours=10;rrw.comparison='difference';rrw.delta_hours=.5;rrw.comparison_label='Есть расхождение';}
  ledger.push(rrw);
 }
 d.ledger=ledger;d.shifts=records;d.plan=ledger.filter(x=>x.plan).map(x=>x.plan);d.issues=[];d.months=[month,prevMonth,offset(today,-65).slice(0,7)];
 d.now=today+'T12:00:00+03:00';d.summary={...d.summary,hours:records.reduce((s,x)=>s+x.hours,0),shifts:records.length,earned:records.reduce((s,x)=>s+x.earnings,0)};
 d.capabilities={writes:false,offline_submission:false,workspace:false};return d;
};
const server=makeServer(()=> 'night'),out=path.join(__dirname,'history-qa');fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],requests=[],unexpected=[];const wait=ms=>new Promise(r=>setTimeout(r,ms));
const check=(name,val,detail)=>{checks.push({name,passed:!!val,detail});if(!val)console.log('FAIL',name,JSON.stringify(detail));};
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mini/';
 browser=await pp.launch({headless:true,args:['--disable-extensions','--no-first-run']});
 const p=await browser.newPage();p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
 let rejectPrior=true,delayPrior=false;
 await p.setRequestInterception(true);
 p.on('request',async req=>{
  try{
   if(req.url().startsWith('data:'))return req.continue();
   if(!req.url().startsWith(url)){unexpected.push(req.url());return req.abort();}
   const route=new URL(req.url()).pathname;
   if(route==='/mini/telegram-web-app.js')return req.respond({status:200,contentType:'application/javascript',body:'window.Telegram={WebApp:{initData:"fixture-only",version:"9.1",colorScheme:"dark",ready(){},expand(){},onEvent(){},offEvent(){},setHeaderColor(){},setBackgroundColor(){},setBottomBarColor(){},enableClosingConfirmation(){},disableClosingConfirmation(){},enableVerticalSwipes(){},disableVerticalSwipes(){},BackButton:{show(){},hide(){},onClick(){},offClick(){}},HapticFeedback:{selectionChanged(){},notificationOccurred(){},impactOccurred(){}}}};'});
   if(route.includes('/api/')){
    const payload=JSON.parse(req.postData()||'{}');
    requests.push({route,method:req.method(),payload,authenticated:req.headers()['x-telegram-init-data']==='fixture-only'});
    if(route==='/mini/api/workspace'&&payload.view==='security'&&payload.action==='status')return req.respond({status:200,contentType:'application/json',body:JSON.stringify({enabled:false})});
    if(route==='/mini/api/state'){
      if(payload.month===prevMonth&&rejectPrior){rejectPrior=false;return req.respond({status:503,contentType:'application/json',body:JSON.stringify({error:'fixture_offline'})});}
      if(payload.month===prevMonth&&delayPrior)await wait(850);
      return req.respond({status:200,contentType:'application/json',body:JSON.stringify(makeState(payload.month))});
    }
    unexpected.push(route);return req.respond({status:400,contentType:'application/json',body:'{"error":"unexpected"}'});
   }
   return req.continue();
  }catch(e){if(!/already handled|Invalid InterceptionId|Target closed/i.test(String(e)))errors.push(String(e));}
 });
 await p.evaluateOnNewDocument(()=>{if(location.protocol==='http:')try{localStorage.setItem('workshift_home_scene_v1','night');localStorage.setItem('workshift_theme','dark');localStorage.setItem('workshift_home_motion_v1','off');localStorage.setItem('workshift_session_lock_minutes_v1','0')}catch(e){}});
 await p.setViewport({width:393,height:718,deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await p.goto(url,{waitUntil:'networkidle0'});
 await p.waitForFunction(()=>document.querySelectorAll('.mn-schedule-card[data-history=true]').length===7);
 const snap=()=>p.evaluate(()=>{const q=s=>document.querySelector(s),c=q('.mn-schedule-card[data-selected=true]'),h=q('#mn-schedule-history');return {date:c?.dataset.day,kind:c?.dataset.kind,history:c?.dataset.history,selected:c?.innerText,summary:h.hidden?'':h.innerText,hidden:h.hidden,metrics:q('#mn-history-metrics').innerText,details:q('#mn-history-detail').innerText,open:q('#mn-schedule-content').dataset.open,private:document.body.dataset.moneyPrivate,upcomingHidden:q('.mn-schedule-upcoming').hidden,days:q('#mn-schedule-track').children.length,dots:q('#mn-schedule-dots').children.length,scroll:document.documentElement.scrollWidth,w:innerWidth};});
 const selected=async day=>{await p.waitForFunction(d=>document.querySelector('.mn-schedule-card[data-selected=true]')?.dataset.day===d,{},day);await wait(180);return snap()};
 await p.click('#mn-schedule-toggle');await selected(today);let s=await snap();
 check('Today opens centered with two directions',s.date===today&&s.days===14&&s.dots===7&&!s.upcomingHidden&&s.hidden&&s.scroll===393,s);
 await p.screenshot({path:path.join(out,'01-today-phone.png')});
 const touch=async(dx)=>{
  const client=await p.createCDPSession();const r=await p.$eval('#mn-schedule-track',e=>{const b=e.getBoundingClientRect();return {x:b.x+b.width*.5,y:b.y+b.height*.45}});
  const startX=r.x-dx/2;
  const point=x=>[{x,y:r.y,id:1,radiusX:4,radiusY:4,force:1}];
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(startX)});
  for(let i=1;i<=12;i++){await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point(startX+dx*i/12)});await wait(28);}
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await client.detach();await wait(650);
 };
 await touch(252);s=await selected(offset(today,-1));
 check('Right swipe selects actual yesterday',s.history==='true'&&s.kind==='worked'&&s.upcomingHidden&&!s.hidden&&s.selected.includes('21:00 — 08:00'),s);
 check('Real paid hours, break and earnings masking',s.metrics.includes('10 ч 30 мин')&&s.metrics.includes('30 мин')&&s.metrics.includes('•••• ₽')&&!s.summary.includes('3 150'),s);
 check('Plan and office comparison are separate facts',s.details.includes('По графику')&&s.details.includes('По табелю')&&s.details.includes('Есть расхождение'),s);
 await p.screenshot({path:path.join(out,'02-yesterday-private.png')});
 await p.click('#mn-history-money');await wait(150);s=await snap();
 check('Explicit reveal shows actual earnings',s.private==='false'&&s.metrics.replace(/\s/g,'').includes('3150₽'),s);
 await p.click('#mn-history-money');await wait(100);s=await snap();
 check('Hiding immediately removes numeric earnings',s.private==='true'&&s.metrics.includes('•••• ₽')&&!s.metrics.replace(/\s/g,'').includes('3150'),s);
 await p.$eval('#mn-schedule-scroll',e=>e.scrollTop=0);
 await p.click('#mn-schedule-prev');s=await selected(offset(today,-2));
 check('Missing fact is not invented zero',s.selected.includes('Нет отметки')&&s.metrics.includes('—')&&!s.metrics.includes('0 ч 00 мин')&&!s.metrics.includes('0 ₽'),s);
 await p.click('#mn-schedule-prev');await selected(priorDay);
 await p.waitForFunction(()=>document.getElementById('mn-history-feedback').innerText.includes('Сервер'));
 check('Previous month failure offers retry',await p.$eval('#mn-history-retry',e=>!e.hidden),await snap());
 await p.click('#mn-history-retry');
 await p.waitForFunction(()=>document.getElementById('mn-history-metrics').innerText.includes('8 ч 00 мин'));
 s=await snap();
 check('Previous month read yields two actual shifts',s.date===priorDay&&s.metrics.includes('8 ч 00 мин')&&s.details.includes('Закрытых смен')&&s.details.includes('2')&&s.selected.includes('2 закрытые смены'),s);
 check('Previous month reads do not navigate main or change its month',await p.$eval('body',e=>e.dataset.page==='home')&&requests.filter(r=>r.route==='/mini/api/state'&&r.payload.month===month).length===1,requests);
 check('History requested once per retry, all authenticated',requests.filter(r=>r.route==='/mini/api/state'&&r.payload.month===prevMonth).length===2&&requests.every(r=>r.authenticated),requests);
 await p.$eval('#mn-schedule-scroll',e=>e.scrollTop=0);
 await p.screenshot({path:path.join(out,'03-previous-month.png')});
 await p.click('#mn-schedule-prev');s=await selected(offset(today,-4));
 check('Confirmed rest distinguished from missing fact',s.kind==='off'&&s.selected.includes('Подтверждённый выходной')&&s.metrics.includes('0 ч 00 мин'),s);
 check('Same month cached, no repeated server request',requests.filter(r=>r.route==='/mini/api/state'&&r.payload.month===prevMonth).length===2);
 await p.click('#mn-history-earlier');s=await selected(offset(today,-8));
 check('Earlier week prepends days and selects previous date',s.days===21&&s.history==='true'&&s.dots===7,s);
 await p.click('#mn-schedule-today');s=await selected(today);
 check('Return to today restores upcoming days',s.hidden&&!s.upcomingHidden&&s.history==='false',s);
 await p.keyboard.press('Escape');await wait(500);s=await snap();
 check('Close clears summary and reduces transient history range',s.open==='false'&&s.hidden&&s.metrics===''&&s.details===''&&s.days===14,s);
 await p.click('#mn-schedule-toggle');await selected(today);
 // Move back to the prior month again; old private cache must be cleared.
 await p.click('#mn-schedule-prev');await selected(offset(today,-1));
 await p.click('#mn-schedule-prev');await selected(offset(today,-2));
 delayPrior=true;
 await p.click('#mn-schedule-prev');await selected(priorDay);
 await p.keyboard.press('Escape');await wait(1000);s=await snap();
 check('Late response after closure cannot reveal history',s.hidden&&s.open==='false'&&s.metrics===''&&s.details==='',s);
 check('Read-only endpoints only, no write or external requests',unexpected.length===0&&requests.every(r=>r.route==='/mini/api/state'||r.route==='/mini/api/workspace'&&r.payload.view==='security'&&r.payload.action==='status'),{requests,unexpected});
 const storage=await p.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]));
 check('No financial values stored on device',!storage.includes('3150')&&!storage.includes('2400')&&!storage.includes('fixture-only'));
 check('No JavaScript errors',errors.length===0,errors);
}catch(e){errors.push(e.stack);console.log(e.stack)}finally{
 await browser?.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));
 const report={status:checks.length&&checks.every(x=>x.passed)&&!errors.length?'passed':'failed',checks:checks.length,passed:checks.filter(x=>x.passed).length,results:checks,errors,unexpected,productionDataUsed:false,authenticatedApiMocked:true};
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks,passed:report.passed,failed:checks.filter(x=>!x.passed),errors}));if(report.status!=='passed')process.exitCode=1;
}
})();