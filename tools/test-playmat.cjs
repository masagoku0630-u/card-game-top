const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(data);});});

(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'msedge',headless:true});try{
const ctx=await browser.newContext(),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
for(const width of [390,1440]){await page.setViewportSize({width,height:900});await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI('ヴァンガード/VG-rule.html'));
await page.locator('[data-rule="playmat"]').click();assert.equal(await page.locator('.playmat-hotspot').count(),13);
await page.waitForFunction(()=>{const i=document.querySelector('.playmat-board img');return i?.complete&&i.naturalWidth>0;});
assert.equal(await page.locator('.rules-dialog.is-playmat').evaluate(e=>e.scrollWidth>e.clientWidth),false);
await page.screenshot({path:'.layout-audit/playmat-'+width+'.png'});
for(let i=0;i<13;i++){await page.locator('.playmat-hotspot').nth(i).click();assert(await page.locator('.playmat-zone-dialog').evaluate(e=>e.open));assert((await page.locator('#playmat-zone-text').innerText()).length>20);await page.keyboard.press('Escape');assert(await page.locator('.rules-dialog.is-playmat').evaluate(e=>e.open));}
await page.locator('.playmat-zone-list button').first().click();await page.locator('.playmat-return').click();
await page.keyboard.press('Escape');assert.equal(await page.locator('.rules-dialog.is-playmat').evaluate(e=>e.open),false);
await page.locator('[data-rule="ride"]').click();assert.equal(await page.locator('.rules-dialog.is-playmat').count(),0);await page.keyboard.press('Escape');}
assert.deepEqual(errors,[]);console.log('成功: スマホ・PC、13クリック範囲、説明ポップアップ、Escape・戻る、既存用語、横はみ出しなし');await ctx.close();}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
