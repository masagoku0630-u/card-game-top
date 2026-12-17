const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/masag/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const root=path.resolve('.'),folder='ヴァンガード/VGミッションファイト/';
const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="orange"/></svg>');
const cards=[{cardId:'v',name:'テストV',grade:3,power:13000,shield:0,cardType:'ノーマルユニット',image,effect:''},{cardId:'g',name:'ガード用カード',grade:1,power:8000,shield:20000,cardType:'ノーマルユニット',image,effect:''}];
const side={field:{vanguard:'v'},hand:[],remainingMain:[{cardId:'g',count:50}]};
const mission={id:'guard-test',title:'ガードの進行確認',abilities:false,learn:true,character:'テスト',face:image,story:{lines:[]},player:side,opponent:side};
(async()=>{const server=http.createServer((req,res)=>{try{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep))throw Error();res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.webp')?'image/webp':file.endsWith('.json')?'application/json':'text/html');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}}).listen(0,'127.0.0.1');await new Promise(r=>server.on('listening',r));let browser;
try{browser=await chromium.launch({channel:'msedge',headless:true});for(const viewport of [{width:1440,height:900},{width:844,height:390}]){
const page=await browser.newPage({viewport,reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
await page.route('**/cards_data.json',r=>r.fulfill({json:cards}));
await page.route('**/learn-fight.js',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(folder+'learn-fight.js','utf8')+'\nLearnFight.choose=async()=>{document.querySelector("#learn-setup").close();return {...'+JSON.stringify(mission)+',seen:new Set()};};LearnFight.coach=async()=>{};'}));
await page.route('**/VG-mission.js',r=>r.fulfill({contentType:'text/javascript',body:'VGRecipeStore.load=async()=>[];const originalStart=MissionBattle.start;MissionBattle.start=(...args)=>(window.testBattle=originalStart(...args));\nconst originalAction=MissionLearning.action;MissionLearning.action=(s,c,k,choices)=>k==="attack"?(choices.find(x=>x.value)?.value||null):originalAction(s,c,k,choices);\n'+fs.readFileSync(folder+'VG-mission.js','utf8')}));
await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI(folder)+'VG-mission.html?learn=1');
if(viewport.width===844) await page.getByRole('button',{name:'TAP TO START',exact:true}).click();
await page.locator('#story[open] .story-skip').click();
await page.getByRole('button',{name:'手札を確定',exact:true}).waitFor();
await page.locator('#hand > button').nth(1).click();await page.locator('#hand > button').nth(3).click();await page.emulateMedia({reducedMotion:'no-preference'});
await page.getByRole('button',{name:'選択したカードを交換',exact:true}).click();
await page.locator('.ability-card-flight').waitFor({state:'visible'});
assert.equal(await page.locator('#hand > button').evaluateAll(items=>items.filter(e=>e.style.visibility==='hidden').length),2);
await page.locator('.ability-shuffle-card').first().waitFor({state:'visible'});assert.equal(await page.locator('#hand > button').count(),3);
await page.emulateMedia({reducedMotion:'reduce'});
await page.waitForFunction(()=>window.testBattle?.state.turnNumber===2&&window.testBattle.state.phase==='main'&&!document.querySelector('.arena').inert);
await page.getByRole('button',{name:'メイン終了',exact:true}).click();await page.getByRole('button',{name:'アタック終了',exact:true}).click();
let guards=0;const deadline=Date.now()+45000;
while(Date.now()<deadline){
 const state=await page.evaluate(()=>({turn:window.testBattle.state.turnNumber,phase:window.testBattle.state.phase}));if(state.turn>=4&&state.phase==='main')break;
 if(await page.getByRole('button',{name:'ガードを確定',exact:true}).isVisible()){
  assert.equal(await page.evaluate(()=>document.querySelector('.arena').inert),false);
  const eligible=page.locator('#hand > button:enabled');if(await eligible.count()){await eligible.first().click();assert.equal(await eligible.first().getAttribute('aria-pressed'),'true');await eligible.first().click();assert.equal(await eligible.first().getAttribute('aria-pressed'),'false');await eligible.first().click();}
  await page.getByRole('button',{name:'ガードを確定',exact:true}).click();guards++;
 }
 await page.waitForTimeout(100);
}
assert.ok(guards>0,'手動ガードが発生する');assert.equal(await page.evaluate(()=>window.testBattle.state.turnNumber),4);assert.equal(await page.evaluate(()=>window.testBattle.state.turn),'player');assert.deepEqual(errors,[]);await page.close();
console.log('PASS: learn mode opening → NPC first turn → player turn → NPC third-turn attacks → manual guards → player fourth turn '+viewport.width);
}}finally{await browser?.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1});
