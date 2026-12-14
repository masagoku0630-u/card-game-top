const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE
  || 'C:/Users/masag/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const root = path.resolve(__dirname, '../..');
const vg = 'VG/';
const dm = 'DM/';
const cases = [
  ['共通入口', 'card game top/index.html'],
  ['VGホーム', vg+'index.html'],
  ['VG商品一覧', vg+'VG商品別フォルダ/VG-goods-top.html'],
  ['VGカードリスト', vg+'VGカードリスト/VG-list.html'],
  ['VGルール紹介', vg+'VG-rule.html'],
  ['VGデッキ作成トップ', vg+'VGデッキ作成/VG-Deck-top.html'],
  ['VGデッキ編集', vg+'VGデッキ作成/VG-Deck-menu.html?nation=ケテルサンクチュアリ'],
  ['VG商品情報登録', vg+'登録・開発/VG-product-register.html'],
  ['VG管理トップ', vg+'登録・開発/index.html'],
  ['DMホーム', dm+'index.html'],
  ['DM商品一覧', dm+'DM商品別フォルダ/DM-goods-top.html'],
  ['DMカードリスト', dm+'DMカードリスト/DM-list.html'],
  ['DMルール紹介', dm+'DM-rule.html'],
  ['DMデッキ作成トップ', dm+'DMデッキ作成/DM-Deck-top.html'],
  ['DMデッキ編集', dm+'DMデッキ作成/DM-Deck-menu.html?format=original'],
  ['DM管理トップ', dm+'登録・開発/index.html']
];
const mime = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.json':'application/json',
  '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg' };

(async()=>{
  const server=http.createServer((req,res)=>{
    try {
      const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
      if(!file.startsWith(root+path.sep) || !fs.statSync(file).isFile()) throw Error('not found');
      res.setHeader('Content-Type',mime[path.extname(file)] || 'application/octet-stream');
      const stream=fs.createReadStream(file);
      stream.on('error',()=>res.destroy());
      res.on('close',()=>stream.destroy());
      stream.pipe(res);
    } catch {
      res.statusCode=404;
      res.end();
    }
  }).listen(0,'127.0.0.1');
  await once(server,'listening');
  let browser;
  let failures=0;
  try {
    browser=await chromium.launch({channel:'msedge',headless:true});
    const origin='http://127.0.0.1:'+server.address().port+'/';
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    for(const [name,route] of cases) {
      const errors=[];
      const report=error=>errors.push(error.message);
      page.on('pageerror',report);
      try {
        await page.goto(origin+encodeURI(route),{waitUntil:'domcontentloaded',timeout:25000});
        const dataPage=route.includes('-list.html') || route.includes('-Deck-menu.html');
        if(dataPage) await page.waitForFunction(()=>document.querySelector('#cardList img'),{},{timeout:25000});
        if(name==='VG商品一覧') await page.locator('.product-card:visible').first().waitFor();
        const sizes=[];
        for(const width of [320,390,768,1440]) {
          await page.setViewportSize({width,height:900});
          const metrics=await page.evaluate(()=>{
            const root=document.documentElement;
            const overflow=root.scrollWidth-root.clientWidth;
            const header=document.querySelector('.site-header');
            const headerWidth=header && header.scrollWidth-header.clientWidth;
            const grid=document.querySelector('.product-grid');
            const columns=grid && getComputedStyle(grid).gridTemplateColumns.split(' ').length;
            const items=grid && [...grid.querySelectorAll('.product-card')].filter(el=>el.getClientRects().length).slice(0,4);
            const spills=items?.filter(el=>el.scrollWidth-el.clientWidth>1).length || 0;
            const outliers=overflow>1 ? [...document.querySelectorAll('body *')].filter(el=>{
              const bounds=el.getBoundingClientRect();
              return bounds.width>0 && bounds.right>root.clientWidth+1 && !el.closest('svg');
            }).slice(0,5).map(el=>[el.tagName,el.id,el.className].filter(Boolean).join('.')) : [];
            return {overflow,headerWidth,columns,spills,outliers};
          });
          sizes.push({width,...metrics});
        }
        const problems=sizes.filter(item=>item.overflow>1 || item.headerWidth>1 || item.spills
          || (name==='VG商品一覧' && item.columns!==(item.width<=768?2:4)));
        if(problems.length || errors.length)failures++;
        console.log(name,JSON.stringify({problems,errors}));
      } catch(error) {
        failures++;
        console.log(name,JSON.stringify({error:error.message,errors}));
      } finally {
        page.removeListener('pageerror',report);
      }
    }
  } finally {
    await browser?.close();
    server.close();
  }
  process.exitCode=Number(failures>0);
})().catch(error=>{console.error(error);process.exitCode=1;});
