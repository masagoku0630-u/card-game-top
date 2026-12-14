const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const root=path.resolve(__dirname,'../..');
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'msedge',headless:true});try{
const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844}}),page=await ctx.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
const base=`http://127.0.0.1:${server.address().port}/`+encodeURI('VG/VGデッキ作成/');

async function select(id) {
 await page.locator('#recipeExisting option[value="'+id+'"]').waitFor({state:'attached'});
 await page.locator('#recipeExisting').selectOption(id);
 await page.waitForURL('**/VG-Recipe-register.html?deck='+id);
 await page.waitForFunction(()=>document.querySelector('#deckName').value && !document.querySelector('#saveDeck').disabled);
 assert.equal(await page.locator('#recipeExisting').inputValue(),id);
}
async function save() {
 const downloading=page.waitForEvent('download');await page.locator('#saveDeck').click();
 const data=JSON.parse(fs.readFileSync(await (await downloading).path(),'utf8'));
 await page.waitForFunction(()=>!location.search);
 assert.equal(await page.locator('#recipeExisting').inputValue(),'');
 assert.equal(await page.locator('#saveDeck').isVisible(),false);
 assert.equal(await page.locator('#cardList').textContent(),'');
 return data.recipes;
}
await page.goto(new URL('../登録・開発/VG-Recipe-register.html', base).href);
await select('akina-001');
assert.equal(await page.locator('#recipeEdit').count(),0);
await page.locator('[data-zone="main"]').click();
await page.locator('#cardList .card-quantity').first().locator('button').last().click();
const one=await save();const firstCards=one.find(r=>r.recipeId==='akina-001').mainDeck;assert(firstCards.length);
await select('akina-003');
await page.locator('[data-zone="main"]').click();
await page.locator('#cardList .card-quantity').first().locator('button').last().click();
await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='vanguard.registeredRecipes.v1')throw new DOMException('quota','QuotaExceededError');return original.call(this,k,v);};});
const two=await save();assert.deepEqual(two.find(r=>r.recipeId==='akina-001').mainDeck,firstCards);
assert(two.find(r=>r.recipeId==='akina-003').mainDeck.length);
await select('akina-001');
assert.deepEqual(await page.evaluate(async()=>(await VGRecipeStore.load()).find(r=>r.recipeId==='akina-001').mainDeck),firstCards);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
assert.deepEqual(errors,[]);
console.log('成功: 選択だけで編集、保存後リセット、連続登録、過去デッキ保持、容量不足時の出力と再読み込み');
await ctx.close();}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
