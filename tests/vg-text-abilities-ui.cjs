const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/masag/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const root=path.resolve('.'),folder='ヴァンガード/VGミッションファイト/';
const catalog=require('./read-card-catalog.cjs')('ヴァンガード/VGカードリスト/cards_data.json');
const picture='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="orange"/></svg>');
const card=(id,name,grade=1)=>({cardId:id,name,grade,power:8000,shield:5000,cardType:'ノーマルユニット',image:picture,effect:''});
const cards=[{...catalog.find(c=>c.name.includes('オディウム')),cardId:'odi',image:picture},{...catalog.find(c=>c.name.includes('マグノリア')),cardId:'mag',image:picture},card('one','後列A'),card('two','後列B',2),card('v','相手V',3)];
const zone=(cardId,count)=>[{cardId,count}];
const side={field:{vanguard:'mag',backLeft:'one',backRight:'two'},hand:zone('one',2),soul:zone('one',1),damage:zone('one',1),remainingMain:zone('one',30)};
(async()=>{
 const server=http.createServer((req,res)=>{try{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep))throw Error();res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.webp')?'image/webp':'text/html');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.on('listening',r));let browser;
 try{
  browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({reducedMotion:'reduce'});page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/VG-mission.js',r=>r.fulfill({contentType:'text/javascript',body:'const originalStart=MissionBattle.start;MissionBattle.start=(...args)=>(window.testBattle=originalStart(...args));\n'+fs.readFileSync(folder+'VG-mission.js','utf8')}));
  await page.route('**/cards_data.json',r=>r.fulfill({json:cards}));
  await page.route('**/missions.json',r=>r.fulfill({json:{version:1,missions:[{id:'text-test',title:'能力文の確認',abilities:true,player:side,opponent:{...side,field:{vanguard:'v'}}}]}}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI(folder)+'VG-mission.html?mission=text-test');
  await page.locator('#custom-ability').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('.arena').inert);
  await page.locator('#custom-ability').click();await page.locator('#detail > div > button').first().click();
  await page.getByRole('heading',{name:/ドロップに置くカード/}).waitFor();await page.locator('#detail > div > button').first().click();
  await page.locator('.ability-target-picker').getByRole('button',{name:'後列A',exact:true}).click();await page.getByRole('button',{name:'はい',exact:true}).click();
  await page.locator('.ability-target-picker').getByRole('button',{name:'後列B',exact:true}).click();await page.getByRole('button',{name:'はい',exact:true}).click();
  await page.getByRole('button',{name:'支払う',exact:true}).click();await page.getByRole('heading',{name:/裏向きにするダメージ/}).waitFor();await page.locator('#detail > div > button').first().click();
  await page.waitForFunction(()=>document.querySelector('[data-unit-side="player"][data-unit-slot="backLeft"] .power')?.textContent==='18,000');
  assert.equal(await page.locator('#custom-ability').isVisible(),false);
  await page.getByRole('button',{name:'メイン終了',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('.arena').inert);
  await page.locator('[data-unit-side="player"][data-unit-slot="backLeft"]').click();assert.ok(await page.locator('[data-unit-side="player"][data-unit-slot="backLeft"]').evaluate(e=>e.classList.contains('chosen')));
  // 未対応のファントムスキルは、能力詳細から確認できる。
  const v=page.locator('[data-unit-side="player"][data-unit-slot="vanguard"]');await v.click();await v.click();await page.getByRole('button',{name:'能力の解釈状況',exact:true}).click();assert.match(await page.locator('#detail-text').textContent(),/ファントムスキル/);
  await page.locator('#close').click();
  await page.evaluate(async()=>{
    const b=window.testBattle,w=b.state.player;b.skills.resetSlot(w,'vanguard');w.field.vanguard='odi';w.gauge=Array(5).fill('one');w.hand=['one','one'];
    const skill=b.skills.available('battleEnd',{slot:'vanguard',side:'player'}).find(r=>r.divine);
    if(!skill||!await b.skills.run(skill,async(t,o)=>o[0]))throw Error('追加ターンを取得できません');
  });
  await page.getByRole('button',{name:'アタック終了',exact:true}).click();
  await page.waitForFunction(()=>window.testBattle.state.turnNumber===2 && window.testBattle.state.phase==='battle' && !document.querySelector('.arena').inert);
  assert.deepEqual(await page.evaluate(()=>({turn:window.testBattle.state.turn,skip:window.testBattle.state.activeExtra.skip,drive:window.testBattle.skills.drive(window.testBattle.state.player,'vanguard')})),{turn:'player',skip:['ride','main'],drive:1});
  assert.deepEqual(errors,[]);console.log('PASS: full page script loading, main ability selection, soul cost, direct board targets/confirmation, additional cost, power display, rear attack selection, diagnostics, no page errors');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
