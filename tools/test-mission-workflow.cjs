const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(data);});});

(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'msedge',headless:true});try{
const ctx=await browser.newContext(),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI('ヴァンガード/VGミッションファイト/mission-editor.html'));
assert(await page.locator('#id').evaluate(e=>e.readOnly));await page.locator('#title').fill('フロー確認');await page.locator('#editor button').click();
const missionId=await page.locator('#id').inputValue();assert.equal(missionId,'01');
await page.locator('#sides button').first().click();await page.waitForURL('**/mission-deck.html?**');
await page.locator('[data-zone="main"]').click();await page.locator('#cardList .card-quantity').first().waitFor({timeout:10000}).catch(async e=>{console.log(errors,await page.locator('body').innerText());throw e;});
await page.locator('#cardList .card-quantity').first().locator('button').last().click();await page.locator('#deckName').fill('自分のデッキ');await page.locator('#saveDeck').click();
await page.waitForFunction(()=>JSON.parse(localStorage.getItem('vg.missions.v1')).missions[0].player.editorDeck);
assert(decodeURI(page.url()).includes('/VGミッションファイト/mission-deck.html'));await page.reload();await page.waitForFunction(()=>!document.querySelector('#saveDeck').disabled);assert.equal(await page.locator('#deckName').inputValue(),'自分のデッキ');
for(const width of [390,1440]){await page.setViewportSize({width,height:900});await page.locator('[data-zone="main"]').click();await page.screenshot({path:'.layout-audit/mission-deck-'+width+'.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
await page.locator('#recipeRegistration a').click();await page.locator('#placement').click();await page.waitForURL('**/mission-placement.html?**');
await page.locator('.placement-card').waitFor();assert.equal(await page.locator('.placement-card').count(),1);assert.equal(await page.locator('.assignment select').inputValue(),'deck');assert.equal(await page.locator('.assignment input').inputValue(),'1');assert.equal(await page.locator('.assignment input').getAttribute('max'),'1');
await page.locator('.assignment input').fill('2');assert.equal(await page.locator('.assignment input').inputValue(),'1');
await page.locator('.assignment select').selectOption('hand');
await page.locator('#preview').click();await page.waitForURL('**/VG-mission.html?**');await page.locator('.hand button').waitFor();assert.equal(await page.locator('.hand button').count(),1);
await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI('ヴァンガード/VGミッションファイト/mission-editor.html?mission='+missionId));
await page.locator('#sides fieldset').nth(1).locator('button').click();await page.locator('#saveDeck').waitFor();await page.waitForFunction(()=>!document.querySelector('#saveDeck').disabled);await page.locator('[data-zone="main"]').click();await page.locator('#cardList .card-quantity').first().locator('button').last().click();await page.locator('#deckName').fill('相手のデッキ');await page.locator('#saveDeck').click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('vg.missions.v1')).missions[0].opponent.editorDeck);
const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('vg.missions.v1')).missions[0]);assert.equal(saved.player.editorDeck.name,'自分のデッキ');assert.equal(saved.opponent.editorDeck.name,'相手のデッキ');assert.equal(saved.player.hand[0].count,1);
assert.deepEqual(errors,[]);console.log('成功: ミッション作成→通常デッキUIで追加・保存→別画面で配置→超過チェック→プレビュー');await ctx.close();}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});

