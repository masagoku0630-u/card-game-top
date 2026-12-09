// Local, read-only browser audit. Results and screenshots stay outside the site build.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || path.join(process.env.USERPROFILE, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
if(process.argv.includes('--final')) { process.env.AUDIT_WIDTHS='360,1440'; process.env.AUDIT_INTERACTIVE='1'; }
if(process.argv.includes('--edges')) { process.env.AUDIT_WIDTHS='320,390,768,820,1024,1920'; process.env.AUDIT_MATCH='(top|menu|list|rule|register)\\.html$'; }
const root = path.resolve(__dirname, '..');
const out = path.resolve(__dirname, '../.layout-audit');
fs.mkdirSync(out, {recursive:true});
function walk(dir) { return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory() ? (['node_modules','img','.layout-audit','.git'].includes(e.name)?[]:walk(path.join(dir,e.name))) : e.name.endsWith('.html') ? [path.relative(root,path.join(dir,e.name)).replaceAll('\\','/')] : []); }
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.jsonc':'text/plain; charset=utf-8'};
const server=http.createServer((req,res)=>{let file;try{file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{res.writeHead(400).end();return;}if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.stat(file,(e,s)=>{if(e||!s.isFile()){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const results=[]; const files=walk(root).filter(f=>!process.env.AUDIT_MATCH||new RegExp(process.env.AUDIT_MATCH).test(f));
 try {for(const width of (process.env.AUDIT_WIDTHS||'360,390,768,1024,1440,1920').split(',').map(Number)){
 const context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1});
 const page=await context.newPage(); await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:')?route.continue():route.abort());
 for(const file of files){
 const errors=[];const onError=e=>errors.push(e.stack||e.message);page.on('pageerror',onError);
 const query=file.endsWith('VG-Deck-menu.html')?'?nation='+encodeURIComponent('ドラゴンエンパイア'):'';
 await page.goto(`http://127.0.0.1:${server.address().port}/${file}${query}`,{waitUntil:'load'});
 await page.waitForTimeout(file.includes('商品別')&&!file.includes('goods-top')?30:350);
 const result=await page.evaluate(()=>{const w=innerWidth;return {overflow:document.documentElement.scrollWidth-w, offenders:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width&&r.height&&(r.right>w+2||r.left< -2)&&s.position!=='fixed'&&!e.closest('[hidden]');}).slice(0,18).map(e=>({tag:e.tagName,id:e.id,class:e.className,right:Math.round(e.getBoundingClientRect().right),text:e.textContent.trim().slice(0,55)})),brokenImages:[...document.images].filter(i=>i.getAttribute('src')&&i.complete&&!i.naturalWidth).length};});
 results.push({file,width,...result,errors});
 if(process.env.AUDIT_INTERACTIVE){
 async function capture(label){const info=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,panels:[...document.querySelectorAll('dialog[open],.card-modal-content,.modal-content,.character-popup,.deck-recipe-popup')].filter(e=>e.getBoundingClientRect().width&&getComputedStyle(e).visibility!=='hidden').map(e=>({class:e.className,id:e.id,overflow:e.scrollWidth-e.clientWidth,width:e.getBoundingClientRect().width}))}));results.push({file,width,state:label,...info});console.log(JSON.stringify({file,width,state:label,...info}));await page.screenshot({path:path.join(out,`${width}-${file.replaceAll('/','_')}-${label}.png`)});}
 if(await page.locator('.menu-button').isVisible().catch(()=>false)){await page.locator('.menu-button').click();results.push({file,width,state:'menu',visible:await page.locator('.global-nav').isVisible()});await capture('menu');await page.locator('.menu-button').click();}
 if(file.includes('Deck-menu')||file.endsWith('-list.html')){
  try{await page.locator('#cardList .card').first().waitFor({timeout:20000});await page.locator('#cardList .card img').first().click();await capture('card-detail');if(await page.locator('#closeModalButton').isVisible().catch(()=>false))await page.locator('#closeModalButton').click();else await page.locator('.close-button').click();if(file.includes('Deck-menu')){await page.locator('#openDeckReview').click();await capture('deck-review');}}catch(e){results.push({file,width,state:'interaction-error',message:e.message.slice(0,300)});}
 }
 if(file.endsWith('VG-Deck-top.html')){try{await page.locator('.character-card').first().click();await capture('character');await page.locator('.character-popup-recipe-button').first().click();await page.waitForTimeout(1200);await capture('recipe');}catch(e){results.push({file,width,state:'interaction-error',message:e.message.slice(0,300)});}}
 }
 if(result.overflow>2)console.log(JSON.stringify({file,width,...result}));
 if(!file.includes('商品別')||file.includes('goods-top')||file.includes('D-BT01.html'))await page.screenshot({path:path.join(out,`${width}-${file.replaceAll('/','_')}.png`),fullPage:false});
 page.off('pageerror',onError);
 }await context.close();console.log(`DONE width=${width} pages=${files.length}`);
 }}finally{fs.writeFileSync(path.join(out,process.argv.includes('--final')?'final-results.json':process.argv.includes('--edges')?'edges-results.json':process.env.AUDIT_INTERACTIVE?'interactions.json':'results.json'),JSON.stringify(results,null,2));await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
