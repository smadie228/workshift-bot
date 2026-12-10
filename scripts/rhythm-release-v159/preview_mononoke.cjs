/* Local demonstration only. Uses real candidate UI and an explicitly fictional planned day. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../../miniapp');
const assets=JSON.parse(fs.readFileSync(path.join(__dirname,'preview-assets.json'),'utf8'));
const routes={'/mini/':'index.html','/mini/app.js':'app.js','/mini/app.css':'app.css','/mini/logo.svg':'logo.svg','/mini/telegram-web-app.js':'vendor/telegram-web-app.js','/mini/echarts.min.js':'vendor/echarts.min.js','/mini/rhythm-motion.js':'rhythm-motion.js','/mini/rhythm-motion.css':'rhythm-motion.css',...assets};
function fixture(code,scenario){
 if(scenario==='original')return code;
 // Prevent the fictional monthly sample records from masking today's staged
 // scenario when the calendar date happens to be the 3rd, 6th, 10th or 12th.
 // Preserve the sample counts and amounts; only relocate the synthetic date.
 code=code.replace('shifts:entries,plan:[','shifts:entries.map((row,i)=>row.day===moscowDay()?{...row,day:row.day.slice(0,8)+(["02","05","09","11"][i])}:row),plan:[');

 if(scenario==="night")code=code.replace("current_plan:null,next_shift:days[1]","current_plan:null,next_shift:days[0]");
 code=code.replace('let homeScenePreference="auto",homeMotionEnabled=true;','let homeScenePreference="night",homeMotionEnabled=true;');
 const kind=scenario==='off'?'off':scenario==='idle'||scenario==='completed'?'null':'shift';
 code=code.replace('const kind=[null,"shift","off",null,"shift","off",null][i];','const kind=['+(kind==='null'?'null':'"'+kind+'"')+',"shift","off",null,"shift","off",null][i];');
 if(scenario==='day')code=code.replaceAll('?"16:00":null','?"09:00":null').replaceAll('?"02:00":null','?"18:00":null').replace('next_day:kind==="shift",has_actual:false','next_day:false,has_actual:false');
 else code=code.replaceAll('?"16:00":null','?"21:00":null').replaceAll('?"02:00":null','?"08:00":null');
 if(scenario==='completed')code=code.replace('status:kind==="shift"?"planned":kind==="off"?"off":"unspecified"','status:i===0?"worked":kind==="shift"?"planned":kind==="off"?"off":"unspecified"');
 if(scenario==='active'||scenario==='break'){
  code=code.replace('active:null,break:{active:false,on_break:false,tracked:false,minutes:0}','active:{id:999,start:new Date(Date.now()-3600000).toISOString()},break:{active:true,on_break:'+(scenario==='break')+',tracked:true,minutes:0}');
 }
 return code;
}
function makeServer(getState=()=> 'night'){
 return http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1').pathname;
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return}
  const f=routes[u];if(!f){res.writeHead(404);res.end();return}
  let content=fs.readFileSync(path.join(root,f));if(f==='app.js')content=fixture(content.toString('utf8'),getState());
  const mime=f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.svg')?'image/svg+xml':f.endsWith('.webp')?'image/webp':'text/html';
  res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'"});
  res.end(req.method==='HEAD'?undefined:content);
 })
}
module.exports={makeServer,fixture};
if(require.main===module){
 const port=Number(process.argv[2]||8766);
 makeServer().listen(port,'127.0.0.1',()=>console.log('DEMO PREVIEW http://127.0.0.1:'+port+'/mini/'));
}
