/* Targeted Chromium lifecycle checks. Every credential is a fictional fixture.
 * Uses the actual security functions and visibility/pagehide listeners from app.js,
 * a real DOM, and deferred mock API/device responses. No production API is called.
 * Usage: node scripts/test_security_lifecycle.cjs [path/to/app.js]
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const output=process.env.SECURITY_OUTPUT||path.join(require('node:os').tmpdir(),'workshift-security-lifecycle-'+process.pid);
const sourcePath=path.resolve(process.argv[2]||path.join(__dirname,'../miniapp/app.js'));
const source=fs.readFileSync(sourcePath,'utf8');
function between(start,end){
 const left=source.indexOf(start),right=source.indexOf(end,left);
 assert.ok(left>=0&&right>left,`Source boundaries found: ${start}`);
 return source.slice(left,right);
}
const globals=between('  const sessionLockOptions=', '  try{const stored=localStorage.getItem("workshift_session_lock_minutes_v1")');
const functions=between('  function clearSessionLockTimer(){','  function savePhonePrivacyPrefs(){');
const lifecycle=between('  document.addEventListener("visibilitychange",()=>{','  window.addEventListener("pageshow",()=>{');
const closeDaySource=between('  let discardPrompt=false;','  function paintSync(){');
const closeWorkspaceSource=between('  async function closeWorkspace(force=false){','  function wsForm(');
const plainUnlockHook=source.match(/byId\("session-unlock"\)\.onclick=[^;\n]+;/)?.[0];
assert.ok(plainUnlockHook,'Actual plain-unlock click binding found');
const harness=`(() => {
 "use strict";
 window.__hidden=false;
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__hidden});
 const byId=id=>document.getElementById(id),query=selector=>document.querySelector(selector);
 const connected=true;
 const tg={BiometricManager:{isInited:true,isBiometricAvailable:true,isAccessGranted:true,isBiometricTokenSaved:true,
  deviceId:'fixture-device-lifecycle',saved:'b'.repeat(64),init(cb){this.isInited=true;cb?.();},
  requestAccess(params,cb){window.__accessCallback=cb;},
  authenticate(params,cb){window.__biometricCallback=cb;},
  updateBiometricToken(token,cb){this.saved=token;this.isBiometricTokenSaved=Boolean(token);cb(true);}}};
 window.__calls=[];window.__requests=[];window.__pending=[];window.__notices=[];window.__reportClears=0;
 let state={},pendingRequest=null,amountsVisible=false,annualData=null;
 function drawChart(){window.__chartDraws=(window.__chartDraws||0)+1;}
 function drawAnnualChart(){window.__annualChartDraws=(window.__annualChartDraws||0)+1;}
 let actualDraft=null,planDraft=null,recoveryDraft=null,breakPanel=null,breakSequence=0,dayReturnFocus=null,commandBusy=false;
 let workspaceLeaving=false,workspaceDirty=false,workspaceBusy=false,workspaceSequence=0,activityEpoch=0;
 let workspaceData=null,workspaceRecord=null,workspacePrivacyFocus=null,workspaceFocus=null;
 let phonePose=null,phonePoseCandidate=null,phonePoseSince=0;
 const phonePrivacyPrefs={autoVisibility:false,shake:false,orientation:false};
 function text(id,value){byId(id).textContent=value;}
 function notify(value){window.__notices.push(value);}
 function setAmountsVisible(value){amountsVisible=value;}
 function stopPhoneMotion(){window.__calls.push('motion-stop');}
 function setPhoneOrientationListener(){}
 function clearWorkspaceReport(){window.__reportClears++;}
 function backgroundRefresh(){}
 function directPlans(){return false;}
 function syncClosingConfirmation(){}
 function syncWorkspacePrivacy(){}
 function workspaceError(value){text('workspace-error',value);}
 function setStatus(){}
 function paint(){window.__calls.push('paint');}
 function navigate(value){window.__calls.push('navigate:'+value);}
 async function ensurePhoneMotion(){
  window.__calls.push('motion-start');
  if(window.__motionGate)await window.__motionGate;
  return true;
 }
 async function reload(){
  window.__calls.push('reload');
  if(window.__reloadGate)await window.__reloadGate;
  return true;
 }
 async function securityPost(payload){
  window.__requests.push({...payload});
  return new Promise((resolve,reject)=>window.__pending.push({resolve,reject}));
 }
 ${globals}
 ${functions}
 ${lifecycle}
 ${closeDaySource}
 ${closeWorkspaceSource}
 initSecuritySettings();
 ${plainUnlockHook}
 window.__test={
  start({enabled=true,locked=true,minutes=5}={}){
   securityChecked=true;securityEnabled=enabled;sessionLockMinutes=minutes;
   securityToken=enabled&&!locked?'fixture-unlock-token':'';
   securityRefreshControls();if(locked)lockSession('startup');
  },
  pin(value='3791'){window.__operation=securityUnlock('pin',value);},
  recovery(value){window.__operation=securityUnlock('recovery',value);},
  biometric(){window.__operation=unlockWithBiometric();},
  enroll(){window.__operation=enableBiometric();},
  allowEnrollmentLater(){tg.BiometricManager.isAccessGranted=false;},
  finishAccess(){tg.BiometricManager.isAccessGranted=true;window.__accessCallback(true);},
  finishBiometric(){window.__biometricCallback(true,tg.BiometricManager.saved);},
  plain(){window.__operation=unlockSession();},
  setHidden(value){window.__hidden=value;document.dispatchEvent(new Event('visibilitychange'));},
  pagehide(){window.dispatchEvent(new Event('pagehide'));},
  lock(){lockSession('manual');},
  prepareSheet(kind){
   dayReturnFocus=workspaceFocus=byId('shift-action');
   byId(kind+'-sheet').hidden=false;query('main').inert=true;
  },
  delayClose(kind){
   window.__operation=new Promise(resolve=>window.__finishClose=resolve).then(()=>kind==='day'?closeDay(true):closeWorkspace(true));
  },
  finishClose(){window.__finishClose();},
  closeSheet(kind){window.__operation=kind==='day'?closeDay():closeWorkspace();},
  resolve(value){const next=window.__pending.shift();if(!next)throw Error('No mock request pending');next.resolve(value);},
  reject(message){const next=window.__pending.shift();if(!next)throw Error('No mock request pending');next.reject(Error(message));},
  delayMotion(){phonePrivacyPrefs.autoVisibility=true;window.__motionGate=new Promise(r=>window.__finishMotion=r);},
  delayReload(){window.__reloadGate=new Promise(r=>window.__finishReload=r);},
  finishMotion(){window.__finishMotion();},finishReload(){window.__finishReload();},
  submit(formId,values){for(const [id,value]of Object.entries(values))byId(id).value=value;
   window.__operation=byId(formId).onsubmit({preventDefault(){}});},
  snapshot(){return {locked:sessionLocked,enabled:securityEnabled,token:securityToken,busy:securityBusy,
   overlayHidden:byId('session-lock').hidden,bodyLocked:document.body.dataset.sessionLocked,
   mainInert:query('main').inert,dayInert:byId('day-sheet').inert,workspaceInert:byId('workspace-sheet').inert,
   dayHidden:byId('day-sheet').hidden,workspaceHidden:byId('workspace-sheet').hidden,focused:document.activeElement?.id||'',
   pinFormHidden:byId('pin-unlock-form').hidden,plainHidden:byId('session-unlock').hidden,
   recoveryHidden:byId('pin-recovery-card').hidden,recoveryText:byId('pin-recovery-code').textContent,
   pinInput:byId('pin-unlock-code').value,recoveryInput:byId('security-recovery-input').value,
   feedback:byId('pin-unlock-feedback').textContent,amountsVisible,
   savedBiometric:tg.BiometricManager.saved,
   requests:window.__requests,notices:window.__notices,calls:window.__calls,
   reportClears:window.__reportClears,storage:localStorage.length+sessionStorage.length};}
 };
})();`;
const html=`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Fictional lifecycle fixture</title><body>
 <main class="shell">
  <button id="shift-action">Смена</button>
  <div id="pin-setup-panel"><form id="pin-setup-form"><input id="pin-setup-code"><input id="pin-setup-confirm"></form></div>
  <div id="pin-manage-panel">
   <details id="pin-change-details"><form id="pin-change-form"><input id="pin-change-old"><input id="pin-change-new"><input id="pin-change-confirm"></form></details>
   <details id="pin-disable-details"><form id="pin-disable-form"><input id="pin-disable-code"></form></details>
  </div>
  <p id="account-security-mode"></p><p id="account-security-status"></p><p id="account-security-feedback"></p>
  <button id="security-biometric-enable">Биометрия</button><p id="security-biometric-status"></p>
  <section id="pin-recovery-card" hidden><p id="pin-recovery-code"></p><button id="pin-copy-recovery">Копировать</button><button id="pin-recovery-saved">Сохранён</button></section>
  <button id="security-lock-now">Заблокировать</button>
 </main>
 <section id="day-sheet" hidden><h2 id="day-heading" tabindex="-1">День</h2><p id="day-privacy-lock" hidden></p></section>
 <section id="workspace-sheet" hidden><h2 id="workspace-heading" tabindex="-1">Кабинет</h2><div id="workspace-content"></div><p id="workspace-error"></p></section>
 <section id="modal" hidden><button id="modal-cancel">Отмена</button></section>
 <section id="session-lock" hidden><p id="session-lock-reason"></p><p id="session-lock-help"></p>
  <button id="session-unlock">Открыть</button>
  <form id="pin-unlock-form"><input id="pin-unlock-code"></form>
  <details id="security-recovery-details"><form id="security-recovery-form"><input id="security-recovery-input"></form></details>
  <button id="security-biometric-unlock">Биометрия</button><p id="pin-unlock-feedback"></p>
 </section><script src="/harness.js"></script></body></html>`;
const server=http.createServer((req,res)=>{
 res.writeHead(200,{'Content-Type':req.url==='/harness.js'?'application/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store'});
 res.end(req.url==='/harness.js'?harness:html);
});
function driver(){
 const candidates=[process.env.PUPPETEER_MODULE, 'puppeteer', 'playwright'].filter(Boolean);
 for(const name of candidates){try{
  const value=require(require.resolve(name,{paths:[process.cwd(),__dirname,process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES].filter(Boolean)}));
  return value.chromium||value;
 }catch{}}
 throw Error('Install Puppeteer or Playwright, or set PUPPETEER_MODULE.');
}
let checks=0,passed=0;
const failures=[];
let fatalError=null;
function eq(actual,expected,message){assert.deepEqual(actual,expected,message);checks++;}
function closed(snapshot,label){
 eq(snapshot.locked,true,label+': logical lock remains');
 eq(snapshot.overlayHidden,false,label+': overlay remains');
 eq(snapshot.bodyLocked,'true',label+': visual privacy remains');
 eq([snapshot.mainInert,snapshot.dayInert,snapshot.workspaceInert],[true,true,true],label+': contents remain inert');
 eq(snapshot.token,'',label+': late token discarded');
 eq(snapshot.amountsVisible,false,label+': sums stay hidden');
}
const fixtureSession={session:'fixture-unlock-token'};
const rotation=n=>String(n).repeat(32);
(async()=>{
 let browser;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=await driver().launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
  async function test(name,body){
   const page=await browser.newPage();const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const call=(method,...args)=>page.evaluate(([name,parameters])=>window.__test[name](...parameters),[method,args]);
    const snapshot=()=>call('snapshot');
    const settle=()=>page.evaluate(async()=>{await window.__operation;await Promise.resolve();});
    const pending=()=>page.waitForFunction(()=>window.__pending.length>0);
    let deadline;
    try{
     await Promise.race([body({page,call,snapshot,settle,pending}),new Promise((_,reject)=>{
      deadline=setTimeout(()=>reject(Error('Targeted case exceeded 8 seconds')),8000);
     })]);
    }finally{clearTimeout(deadline);}
    eq(errors,[],name+': no browser exceptions');passed++;
    process.stdout.write('PASS '+name+'\n');
   }catch(e){failures.push({name,error:e.message});process.stdout.write('FAIL '+name+': '+e.message+'\n');}
   finally{await page.close();}
  }
  for(const event of ['hidden','return-before-response','pagehide'])await test('late PIN: '+event,async({call,snapshot,settle,pending})=>{
   await call('start');await call('pin');await pending();
   if(event==='pagehide')await call('pagehide');
   else{await call('setHidden',true);if(event==='return-before-response')await call('setHidden',false);}
   await call('resolve',fixtureSession);await settle();closed(await snapshot(),event);
  });
  await test('repeat background clears submitted credential fields',async({page,call,snapshot})=>{
   await call('start');await page.evaluate(()=>{document.getElementById('pin-unlock-code').value='37';document.getElementById('security-recovery-input').value='a'.repeat(32);});
   await call('setHidden',true);await call('setHidden',false);
   const result=await snapshot();eq([result.pinInput,result.recoveryInput],['',''],'credential drafts cleared while already locked');
   closed(result,'repeat lock');eq(result.reportClears>=2,true,'report cleanup happens on repeated lock');
  });
  await test('late biometric device callback never reaches API',async({page,call,snapshot,settle})=>{
   await call('start');await call('biometric');await page.waitForFunction(()=>Boolean(window.__biometricCallback));
   await call('setHidden',true);await call('setHidden',false);await call('finishBiometric');await settle();
   const result=await snapshot();closed(result,'late device callback');eq(result.requests.length,0,'stale biometric proof not submitted');
  });
  await test('late biometric API response stays locked',async({page,call,snapshot,settle,pending})=>{
   await call('start');await call('biometric');await page.waitForFunction(()=>Boolean(window.__biometricCallback));
   await call('finishBiometric');await pending();await call('setHidden',true);await call('setHidden',false);
   await call('resolve',fixtureSession);await settle();closed(await snapshot(),'late biometric reply');
  });
  await test('fresh PIN succeeds and double submit makes one request',async({call,snapshot,settle,pending})=>{
   await call('start');await call('pin');await pending();
   // Preserve the first operation promise while submitting the same form again.
   const before=await snapshot();await call('pin');eq((await snapshot()).requests.length,before.requests.length,'duplicate blocked');
   await call('resolve',fixtureSession);await settle();
   const result=await snapshot();eq([result.locked,result.overlayHidden,result.token,result.amountsVisible],[false,true,fixtureSession.session,false],'fresh unlock');
  });
  await test('fresh biometric succeeds',async({page,call,snapshot,settle,pending})=>{
   await call('start');await call('biometric');await page.waitForFunction(()=>Boolean(window.__biometricCallback));
   await call('finishBiometric');await pending();await call('resolve',fixtureSession);await settle();
   const result=await snapshot();eq([result.locked,result.overlayHidden,result.token],[false,true,fixtureSession.session],'fresh biometric unlock');
  });
  await test('plain unlock works through the actual DOM click handler',async({page,call,snapshot})=>{
   await call('start',{enabled:false,locked:true});await page.click('#session-unlock');
   const result=await snapshot();eq([result.locked,result.overlayHidden,result.amountsVisible],[false,true,false],'MouseEvent is not interpreted as an epoch');
  });
  await test('deferred mocked motion init cannot remove a newer lock',async({call,snapshot,settle})=>{
   await call('start',{enabled:false,locked:true});await call('delayMotion');await call('plain');
   await call('setHidden',true);await call('setHidden',false);await call('finishMotion');await settle();
   closed(await snapshot(),'motion continuation');
  });
  await test('lock during reload does not publish late unlock success',async({page,call,snapshot,settle,pending})=>{
   await call('start');await call('delayReload');await call('pin');await pending();await call('resolve',fixtureSession);
   await page.waitForFunction(()=>window.__calls.includes('reload'));await call('setHidden',true);await call('finishReload');await settle();
   const result=await snapshot();closed(result,'reload continuation');
   eq(result.notices.some(x=>x.startsWith('Кабинет открыт.')),false,'no stale success notice');
  });
  await test('setup across background updates lock mode with idle timer off',async({call,snapshot,settle,pending})=>{
   await call('start',{enabled:false,locked:false,minutes:0});
   await call('submit','pin-setup-form',{'pin-setup-code':'3791','pin-setup-confirm':'3791'});await pending();
   await call('setHidden',true);await call('setHidden',false);
   await call('resolve',{...fixtureSession,enabled:true,recovery_code:rotation('a')});await settle();
   const result=await snapshot();closed(result,'setup reply');eq([result.enabled,result.pinFormHidden,result.plainHidden],[true,false,true],'PIN lock replaces plain open');
   eq([result.recoveryHidden,result.recoveryText],[true,''],'new recovery stays out of DOM until fresh unlock');
   await call('pin');await pending();await call('resolve',fixtureSession);await settle();
   eq((await snapshot()).recoveryText,rotation('a'),'recovery preserved after fresh PIN');
  });
  await test('disable across background leaves a working plain unlock',async({call,snapshot,settle,pending})=>{
   await call('start',{enabled:true,locked:false});await call('submit','pin-disable-form',{'pin-disable-code':'3791'});await pending();
   await call('setHidden',true);await call('resolve',{enabled:false});await settle();
   const result=await snapshot();closed(result,'disable reply');eq([result.enabled,result.pinFormHidden,result.plainHidden],[false,true,false],'disabled PIN lock has plain button');
   await call('setHidden',false);await call('plain');await settle();eq((await snapshot()).locked,false,'plain unlock works after confirmed disable');
  });
  await test('change PIN across background cannot reintroduce token',async({call,snapshot,settle,pending})=>{
   await call('start',{enabled:true,locked:false});
   await call('submit','pin-change-form',{'pin-change-old':'3791','pin-change-new':'4839','pin-change-confirm':'4839'});await pending();
   await call('setHidden',true);await call('setHidden',false);
   await call('resolve',{session:'fixture-new-token',recovery_code:rotation('c')});await settle();
   const result=await snapshot();closed(result,'change reply');eq(result.recoveryText,'','rotated recovery not displayed while locked');
   await call('pin','4839');await pending();await call('resolve',{session:'fixture-new-token'});await settle();
   eq((await snapshot()).recoveryText,rotation('c'),'rotated recovery preserved');
  });
  await test('recovery repeats original proof after two background rotations',async({call,snapshot,settle,pending})=>{
   await call('start');const original=rotation('a');
   await call('recovery',original);await pending();await call('setHidden',true);
   await call('resolve',{...fixtureSession,recovery_code:rotation('b')});await settle();
   let result=await snapshot();closed(result,'first recovery rotation');eq([result.recoveryHidden,result.recoveryText,result.storage],[true,'',0],'recovery is memory only');
   await call('setHidden',false);await call('recovery',original);await pending();
   eq((await snapshot()).requests.at(-1).recovery,rotation('b'),'retry sends current server proof');
   await call('setHidden',true);await call('setHidden',false);await call('resolve',{...fixtureSession,recovery_code:rotation('c')});await settle();
   closed(await snapshot(),'second recovery rotation');
   await call('recovery',original);await pending();eq((await snapshot()).requests.at(-1).recovery,rotation('c'),'same original code continues after second rotation');
   await call('resolve',{...fixtureSession,recovery_code:rotation('d')});await settle();result=await snapshot();
   eq([result.locked,result.recoveryHidden,result.recoveryText,result.storage],[false,false,rotation('d'),0],'visible recovery completes with newest code');
   eq(result.calls.includes('navigate:review'),true,'recovery opens save-code section only after unlock');
  });
  await test('fresh recovery succeeds',async({call,snapshot,settle,pending})=>{
   await call('start');await call('recovery',rotation('a'));await pending();
   await call('resolve',{...fixtureSession,recovery_code:rotation('b')});await settle();
   const result=await snapshot();eq([result.locked,result.recoveryText,result.storage],[false,rotation('b'),0],'fresh recovery result');
  });
  await test('enrollment access granted after background does not enroll',async({page,call,snapshot,settle})=>{
   await call('start',{enabled:true,locked:false});await call('allowEnrollmentLater');await call('enroll');
   await page.waitForFunction(()=>Boolean(window.__accessCallback));await call('setHidden',true);await call('setHidden',false);await call('finishAccess');await settle();
   const result=await snapshot();closed(result,'enrollment permission');eq(result.requests.length,0,'no delayed enrollment request');
  });
  await test('explicit lock hides an unsaved recovery code until next unlock',async({call,snapshot,settle,pending})=>{
   await call('start',{enabled:false,locked:false});await call('submit','pin-setup-form',{'pin-setup-code':'3791','pin-setup-confirm':'3791'});await pending();
   await call('resolve',{...fixtureSession,enabled:true,recovery_code:rotation('a')});await settle();eq((await snapshot()).recoveryText,rotation('a'),'fresh setup shows code');
   await call('lock');eq([(await snapshot()).recoveryHidden,(await snapshot()).recoveryText],[true,''],'lock clears code from DOM');
   await call('pin');await pending();await call('resolve',fixtureSession);await settle();eq((await snapshot()).recoveryText,rotation('a'),'unsaved code available after fresh proof');
  });
  await test('hidden page cannot start another unlock',async({call,snapshot,settle})=>{
   await call('start');await call('setHidden',true);await call('pin');await settle();
   const result=await snapshot();closed(result,'hidden direct action');eq(result.requests.length,0,'no hidden proof request');
  });
  for(const kind of ['day','workspace'])await test('late forced '+kind+' close preserves lock and keyboard isolation',async({call,snapshot,settle})=>{
   await call('start',{enabled:true,locked:false});await call('prepareSheet',kind);await call('delayClose',kind);
   await call('setHidden',true);await call('setHidden',false);await call('finishClose');await settle();
   const result=await snapshot();closed(result,'late '+kind+' close');
   eq(result[kind+'Hidden'],true,'confirmed cleanup closes the sheet');
   eq(result.focused==='shift-action',false,'late cleanup cannot restore keyboard focus behind lock');
  });
  for(const kind of ['day','workspace'])await test('unlocked '+kind+' close restores normal keyboard focus',async({call,snapshot,settle})=>{
   await call('start',{enabled:true,locked:false});await call('prepareSheet',kind);await call('closeSheet',kind);await settle();
   const result=await snapshot();eq([result.locked,result.mainInert,result[kind+'Hidden'],result.focused],[false,false,true,'shift-action'],'normal close remains usable');
  });
  if(failures.length)process.exitCode=1;
 }catch(error){fatalError=error.message;console.error(error.stack);process.exitCode=1;}
 finally{
  if(browser)await browser.close();await new Promise(r=>server.close(r));
  const errors=[...failures.map(row=>row.name+': '+row.error),...(fatalError?[fatalError]:[])];
  const report={status:errors.length||!passed?'failed':'passed',suite:'security lifecycle',source:sourcePath,
   cases:passed+failures.length,passed,checks,productionDataUsed:false,errors,failures};
  fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n','utf8');
  console.log(JSON.stringify(report,null,2));console.log('Report: '+path.join(output,'report.json'));
 }
})();
