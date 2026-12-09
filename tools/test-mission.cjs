const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(data);});});

(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'msedge',headless:true});try{
const ctx=await browser.newContext(),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
for(const width of [390,1440]){await page.setViewportSize({width,height:900});await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI('ヴァンガード/VGミッションファイト/VG-mission.html'));
await page.waitForFunction(()=>[...document.images].filter(i=>i.hasAttribute("src")).every(i=>i.complete&&i.naturalWidth>0));
assert.equal(await page.locator('body').evaluate(e=>e.scrollWidth>innerWidth),false);
await page.screenshot({path:'.layout-audit/mission-'+width+'.png'});
assert.equal(await page.locator('.unit,.hand button').count(),0);
await page.locator('#help').click();assert(await page.locator('#detail').evaluate(e=>e.open));await page.locator('#close').click();
if(width===1440){await page.locator('#fullscreen').click();assert(await page.evaluate(()=>!!document.fullscreenElement));await page.locator('#fullscreen').click();assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false);}
}
await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI('ヴァンガード/VG-rule.html'));
await page.locator('#mission-buttons button').first().click();
await page.waitForFunction(()=>document.fullscreenElement?.classList.contains('mission-screen'));
const frame=page.frameLocator('.mission-screen iframe');await frame.locator('#return').click();
await page.waitForFunction(()=>!document.querySelector('.mission-screen')&&!document.fullscreenElement);
await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI('ヴァンガード/VGミッションファイト/mission-editor.html'));
await page.waitForFunction(()=>document.querySelector('#card-options').children.length>0);
const cardId=await page.locator('#card-options option').first().getAttribute('value');
await page.locator('#id').fill('test-mission');await page.locator('#title').fill('テスト');
await page.locator('#player-main').fill(cardId+',2');await page.locator('#player-vanguard').fill(cardId);await page.locator('#player-hand').fill(cardId+',2');
await page.locator('#preview').click();assert((await page.locator('#status').innerText()).includes('超えています'));
await page.locator('#player-hand').fill(cardId+',1');await page.locator('#preview').click();
await page.waitForURL('**/VG-mission.html?mission=test-mission');await page.waitForFunction(()=>document.querySelectorAll('.unit').length===1);assert.equal(await page.locator('.hand button').count(),1);
await page.locator('.hand button').click();assert(await page.locator('#detail').evaluate(e=>e.open));await page.keyboard.press('Escape');
// 2件目の登録をフォームから行い、1件目を残して個別に起動できるか確認。
await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI('ヴァンガード/VGミッションファイト/mission-editor.html'));
await page.waitForFunction(()=>document.querySelector('#select').options.length===2);
await page.locator('#id').fill('mission-2');await page.locator('#title').fill('ミッション2');await page.locator('#player-main').fill(cardId+',2');await page.locator('#player-hand').fill(cardId+',2');await page.locator('#preview').click();await page.waitForURL('**/VG-mission.html?mission=mission-2');
await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI('ヴァンガード/VG-rule.html'));
await page.waitForFunction(()=>document.querySelectorAll('#mission-buttons button').length===2);
assert.deepEqual(await page.locator('#mission-buttons strong').allTextContents(),['テスト','ミッション2']);
await page.locator('#mission-buttons button').nth(1).click();
await page.waitForFunction(()=>document.fullscreenElement?.classList.contains('mission-screen'));
const second=page.frameLocator('.mission-screen iframe');await second.locator('.hand button').nth(1).waitFor();assert.equal(await second.locator('.unit').count(),0);assert.equal(await second.locator('.hand button').count(),2);
await second.locator('#return').click();await page.waitForFunction(()=>!document.querySelector('.mission-screen'));
await page.locator('#mission-buttons button').first().click();const first=page.frameLocator('.mission-screen iframe');await first.locator('.unit').waitFor();assert.equal(await first.locator('.hand button').count(),1);await first.locator('#return').click();
assert.deepEqual(errors,[]);console.log('成功: 盤面PC・スマホ、画像読込、拡大・閉じる・全画面切替、横はみ出しなし');await ctx.close();}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});

