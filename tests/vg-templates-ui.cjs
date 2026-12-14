const fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/masag/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const root=path.resolve(__dirname,'../..'),server=http.createServer((req,res)=>{try{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep))throw Error();res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':'text/html');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}}).listen(0,'127.0.0.1');await new Promise(r=>server.on('listening',r));let browser;
try{browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port+'/'+encodeURI('VG/VGデッキ作成/');
const c=(id,name,grade,type='ノーマルユニット')=>({cardId:id,name,grade,cardType:type,nation:['ドラゴンエンパイア'],effect:'',power:10000});const generatorIds=['DZ-SD02/005','D-PR/1685'];const order=(id,type)=>({...c(id,id,1,type),nation:['なし'],clan:'',regulations:['D','P']});await page.route('**/cards_data.json',r=>r.fulfill({json:[c('D-SD01/001','対象カード',3),c('D-SD02/001','他商品',3),{...c('D-SD01/010','トリガー',0,'トリガーユニット'),triggerType:'クリティカル'},...generatorIds.map(id=>({...c(id,'エネルギージェネレーター',null,'ライドデッキクレスト'),nation:['なし'],regulations:['D','P']})),c('D-SD02/008','他商品のクレスト',null,'ライドデッキクレスト'),order('D-SD01/020','ブリッツオーダー'),{...order('D-SD01/021','ノーマルオーダー'),nation:['ケテルサンクチュアリ']},order('D-SD01/022','セットオーダー'),order('D-SD01/T01','トークンセットオーダー'),order('D-SD02/020','ノーマルオーダー')]}));
await page.goto(new URL('../登録・開発/', base).href+'VG-template-register.html?type=trigger');await page.waitForFunction(()=>document.querySelector('#existing').options.length>1);await page.locator('#existing').selectOption('バランス1');await page.locator('#nation').selectOption('ドラゴンエンパイア');await page.locator('#triggerCatalog button').first().click();await page.locator('.quantity').fill('4');await page.locator('#save').click();assert.match(await page.locator('#status').textContent(),/保存しました/);
await page.evaluate(()=>localStorage.setItem('vanguard.templates.trial.v1',JSON.stringify({decks:[{id:'old-local',name:'保存済み',regulation:'Dスタンダード',ride:{},main:{},g:{}}]})));
await page.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='vanguard.templates.trial.v1')throw new DOMException('Storage full','QuotaExceededError');return original.call(this,key,value);};});
const trialCatalogRequests=[];
const countTrialCatalogRequest=request=>{if(new URL(request.url()).pathname.endsWith('/cards_data.json'))trialCatalogRequests.push(request.url());};
page.on('request',countTrialCatalogRequest);
await page.goto(new URL('../登録・開発/', base).href+'VG-Trial-register.html');await page.waitForFunction(()=>document.querySelector('#trialProduct').options.length>1);
assert.equal(trialCatalogRequests.length,0);
page.off('request',countTrialCatalogRequest);
for (const width of [390,1280]) {
  await page.setViewportSize({width,height:844});
  for (const id of ['VG-DZ-SS10V2','VG-DZ-SS09V2','VG-DZ-SS05/06']) {
    const code=page.locator('.trial-product-code').filter({hasText:'【'+id+'】'});
    assert.ok(await code.evaluate(node=>{const name=node.nextElementSibling;return getComputedStyle(node).whiteSpace==='nowrap'&&node.scrollWidth<=node.clientWidth+1&&name?.offsetTop>node.offsetTop;}),id+' typography at '+width);
  }
}
await page.locator('#trialCovers button').filter({hasText:'【VG-D-SD01】'}).click();await page.locator('#trialOpen:enabled').waitFor();assert.equal(await page.locator('#trialNation').inputValue(),'ドラゴンエンパイア');assert.equal(await page.locator('#trialCovers button').filter({hasText:'26人の先導者'}).count(),26);await page.locator('#trialOpen').click();await page.waitForFunction(()=>document.querySelector('#cardList')?.children.length>0);assert.equal(await page.locator('#cardList [data-card-id="D-SD01/001"]').count(),1);assert.equal(await page.locator('#cardList [data-card-id="D-SD02/001"]').count(),0);
assert.equal(await page.locator('#resetDeckKeyword').count(),1);await page.locator('#deckSearch').fill('なし');await page.locator('#resetDeckKeyword').click();assert.equal(await page.locator('#deckSearch').inputValue(),'');
await page.locator('#rideButtons [data-slot=crest]').click();
for(const id of generatorIds)assert.equal(await page.locator('#cardList [data-card-id="'+id+'"]').count(),1);
await page.locator('#packFilter').selectOption('D-PR');
assert.equal(await page.locator('#cardList [data-card-id="DZ-SD02/005"]').count(),0);
assert.equal(await page.locator('#cardList [data-card-id="D-PR/1685"]').count(),1);
await page.locator('#packFilter').selectOption('');
assert.equal(await page.locator('#cardList [data-card-id="D-SD02/008"]').count(),0);
await page.locator('#zoneButtons [data-zone=main]').click();
for(const id of ['D-SD01/020','D-SD01/021','D-SD01/022'])assert.equal(await page.locator('#cardList [data-card-id="'+id+'"]').count(),1);
for(const id of ['D-SD01/T01','D-SD02/020'])assert.equal(await page.locator('#cardList [data-card-id="'+id+'"]').count(),0);
await page.locator('#cardList [data-card-id="D-SD01/021"] button').last().click();
assert.equal(await page.locator('#cardList [data-card-id="D-SD01/021"] output').textContent(),'1枚');
await page.locator('#deckName').fill('テスト構築済み');
await page.locator('#trialPublish').check();
const download=page.waitForEvent('download');await page.locator('#saveDeck').click();
const saved=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
assert.equal(saved.decks.find(r=>r.id==='D-SD01').main['D-SD01/021'],1);assert.ok(saved.decks.some(r=>r.id==='old-local'));
await page.goto(base+'VG-Deck-menu.html?trial=D-SD01');await page.waitForFunction(()=>document.querySelector('#deckName').value==='テスト構築済み');assert.equal(await page.locator('#deckName').inputValue(),'テスト構築済み');assert.equal(await page.evaluate(()=>VGDeckTriggerSets.config.find(r=>r.name==='バランス1').cardsByNation['ドラゴンエンパイア'][0].quantity),4);
await page.evaluate(async()=>{const rows=await VGTemplateStore.load('trial');delete rows.find(r=>r.id==='D-SD01').main['D-SD01/021'];await VGTemplateStore.save('trial',rows);});
await page.reload();
await page.locator('#zoneButtons [data-zone=main]').click();await page.locator('#loadTriggerSet').click();await page.locator('dialog[open]').waitFor();assert.match(await page.locator('dialog[open]').textContent(),/トリガー ×4枚/);await page.getByRole('button',{name:'キャンセル',exact:true}).click();assert.equal(await page.locator('#deckTriggerFilters button[data-value="スタンド"]').evaluate(e=>e.hidden),true);
await page.evaluate(async()=>{const rows=await VGTemplateStore.load('trial');rows.find(r=>r.id==='D-SD01').main['D-SD01/010']=5;await VGTemplateStore.save('trial',rows);});await page.reload();await page.waitForFunction(()=>document.querySelector('#deckErrors').children.length>0);await page.waitForTimeout(2200);assert.equal(await page.locator('#deckErrors li').count(),0);
await page.goto(base+'VG-Deck-menu.html?regulation='+encodeURIComponent('Vスタンダード')+'&clan='+encodeURIComponent('ロイヤルパラディン'));await page.waitForFunction(()=>!document.querySelector('#saveDeck').disabled);assert.equal(await page.locator('#deckTriggerFilters button[data-value="スタンド"]').evaluate(e=>e.hidden),true);
await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);console.log('PASS: trigger nation save/load, live goods selection, product-only catalog, trial save/download/reopen, keyword reset, mobile width');
}finally{await browser?.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1});
