const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/masag/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
(async()=>{const server=http.createServer((q,r)=>{try{const p=path.join(process.cwd(),decodeURIComponent(q.url.split('?')[0]));r.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.json')?'application/json':'text/html');r.end(fs.readFileSync(p));}catch{r.statusCode=404;r.end();}}).listen(0,'127.0.0.1');await new Promise(r=>server.on('listening',r));const browser=await chromium.launch({channel:'msedge',headless:true});try{
for(const [folder,prefix,preset] of [['ヴァンガード/VGミッションファイト','VG','カウンターブラスト'],['デュエル・マスターズ/DMファイト','DM','ドロー']]){
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/'+encodeURI(folder+'/'+prefix+'-Term-register.html'));
 if(prefix==='VG')await page.locator('#legacy-term-editor > summary').click();
 await page.getByRole('button',{name:preset,exact:true}).click();assert.equal(await page.locator('#name').inputValue(),preset);assert.equal(await page.locator('#amount').isVisible(),false);
 await page.getByRole('button',{name:'保存前の設定で試す'}).click();assert.match(await page.locator('#result').textContent(),/1枚/);
 await page.locator('#number').selectOption('fixed');await page.locator('#amount').fill('2');await page.getByRole('button',{name:'保存する',exact:true}).click();assert.match(await page.locator('#status').textContent(),/保存しました/);
 await page.reload();if(prefix==='VG')await page.locator('#legacy-term-editor > summary').click();await page.locator('#saved').selectOption(preset);assert.equal(await page.locator('#amount').inputValue(),'2');assert.match(await page.locator('#summary').textContent(),/2枚/);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await page.close();
}console.log('PASS: presets, unsaved preview, save/reload preservation and mobile width for VG/DM');}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1});
