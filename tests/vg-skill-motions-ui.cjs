const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/masag/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const root=path.resolve('.'),folder='ヴァンガード/VGミッションファイト/';
const catalog=require('./read-card-catalog.cjs')('ヴァンガード/VGカードリスト/cards_data.json');
const picture='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="orange"/></svg>');
const card=(id,name,grade=1)=>({cardId:id,name,grade,power:8000,shield:5000,cardType:'ノーマルユニット',image:picture,effect:''});
const cards=[{...card('caller','演出テスト',3),effect:'【起】【(V)】:【コスト】[【ソウルブラスト】(1)]することで、あなたのドロップからグレード2以下のユニットを1枚まで選び、コールする。あなたの山札からグレード2以下のユニットを1枚まで選び、コールする。'},{...catalog.find(c=>c.name.includes('オディウム')),cardId:'odi',image:picture},{...catalog.find(c=>c.name.includes('マグノリア')),cardId:'mag',image:picture},card('one','後列A'),card('two','後列B',2),card('v','相手V',3)];
const zone=(cardId,count)=>[{cardId,count}];
const side={field:{vanguard:'mag',backLeft:'one',backRight:'two'},hand:zone('one',2),soul:zone('one',1),damage:zone('one',1),remainingMain:zone('one',30)};
(async()=>{
 const server=http.createServer((req,res)=>{try{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep))throw Error();res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.webp')?'image/webp':'text/html');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}}).listen(0,'127.0.0.1');
 await new Promise(r=>server.on('listening',r));let browser;
 try{
  browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({reducedMotion:'reduce'});page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/VG-mission.js',r=>r.fulfill({contentType:'text/javascript',body:'const originalStart=MissionBattle.start;MissionBattle.start=(...args)=>(window.testBattle=originalStart(...args));\n'+fs.readFileSync(folder+'VG-mission.js','utf8').replace('  let customRules = [];','  let customRules = [];window.testRender=render;window.testMotion=animateSkillMotions;')}));
  await page.route('**/cards_data.json',r=>r.fulfill({json:cards}));
  await page.route('**/missions.json',r=>r.fulfill({json:{version:1,missions:[{id:'text-test',title:'能力文の確認',abilities:true,player:side,opponent:{...side,field:{vanguard:'v'}}}]}}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI(folder)+'VG-mission.html?mission=text-test');
  await page.locator('#custom-ability').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('.arena').inert);
  await page.evaluate(()=>{const w=window.testBattle.state.player;w.field.vanguard='caller';w.drop=['two'];w.soul=['one'];window.testRender();});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#custom-ability').click();await page.locator('#detail > div > button').first().click();
  await page.getByRole('heading',{name:/ドロップに置くカード/}).waitFor();await page.locator('#detail > div > button').first().click();
  await page.getByRole('heading',{name:/コールするユニット/}).waitFor();await page.locator('#detail > div > button').first().click();
  await page.getByRole('dialog',{name:'コール先のサークルを選択'}).getByRole('button',{name:'左前列にコール',exact:true}).click();
  await page.getByRole('heading',{name:/コールするユニット/}).waitFor();await page.locator('#detail > div > button').first().click();
  await page.getByRole('dialog',{name:'コール先のサークルを選択'}).getByRole('button',{name:'右前列にコール',exact:true}).click();
  await page.locator('.ability-card-flight').waitFor({state:'visible'});
  await page.locator('.ability-shuffle-card').first().waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.querySelector('.ability-shuffle-card')&&!document.querySelector('.arena').inert);
  assert.deepEqual(await page.evaluate(()=>({left:window.testBattle.state.player.field.frontLeft,right:window.testBattle.state.player.field.frontRight,soul:window.testBattle.state.player.soul.length})),{left:'two',right:'one',soul:0});
  assert.equal(await page.locator('.ability-target-picker').count(),0);
  // 山札へ戻す移動・シャッフルの順序と終了時のロック復元。
  await page.evaluate(()=>{window.motionDone=false;window.testMotion([{side:'player',id:'two',from:'drop',to:'deck'},{side:'player',shuffle:true}]).then(()=>window.motionDone=true);});
  await page.locator('.ability-card-flight').waitFor({state:'visible'});assert.equal(await page.locator('.ability-shuffle-card').count(),0);
  await page.locator('.ability-shuffle-card').first().waitFor({state:'visible'});await page.waitForFunction(()=>window.motionDone);
  assert.equal(await page.evaluate(()=>document.querySelector('.arena').inert),false);
  await page.evaluate(()=>{window.motionDone=false;window.testMotion([{side:'opponent',shuffle:true}]).then(()=>window.motionDone=true);});
  await page.locator('.ability-shuffle-card').first().waitFor({state:'visible'});
  assert.equal(await page.locator('.ability-shuffle-card').evaluateAll(items=>items.every(img=>img.style.transform.includes('180deg')&&img.getAnimations()[0].effect.getKeyframes().every(k=>!/rotate\(0deg\)/.test(k.transform)))),true);
  await page.waitForFunction(()=>window.motionDone);assert.deepEqual(errors,[]);
  await page.evaluate(()=>{window.testBattle.state.player.removed=['one','two'];window.testBattle.state.opponent.removed=['two'];window.testRender();});
  for(const width of [1280,390]){
    await page.setViewportSize({width,height:844});
    for(const side of ['player','opponent']){const pile=page.locator('.board-pile.removed[data-side="'+side+'"]');const box=await pile.locator('img').boundingBox();assert.ok(box.width>0&&box.height>0);assert.ok(await pile.locator('img').evaluate(img=>img.complete&&img.naturalWidth>0));assert.equal(await pile.evaluate(el=>el.style.left),side==='player'?'100.8%':'-0.8%');}
  }
  await page.getByRole('button',{name:'自分の除外 2枚',exact:true}).click();assert.equal(await page.locator('#detail .pile-list img').count(),2);
  console.log('PASS: soul/drop/deck movement animations, direct circle call selection, shuffle after moves, animation cleanup and input lock restoration');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
