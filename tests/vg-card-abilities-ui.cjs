const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/masag/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'msedge',headless:true});try{
 const page=await browser.newPage({reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const legacy={text:'【起】【(V)】:昇火を起こす。',notes:'以前に保存したメモ。',execution:'【起】【(V)】:1枚引く。'};
 await page.addInitScript(legacy=>{
   Object.defineProperty(globalThis,'LanguageModel',{configurable:true,value:undefined});
   const reviewKey='vanguard.abilityReviews.v1';
   const blockKey='vanguard.abilityBlocks.v1';
   const save=Storage.prototype.setItem;
   if (!localStorage.getItem('test.legacyReviewsSeeded')) {
     save.call(localStorage,reviewKey,JSON.stringify({'以前に確認したカード':'以前の確認記録'}));
     save.call(localStorage,blockKey,JSON.stringify([legacy,{text:'旧形式から削除した能力',deleted:true}]));
     save.call(localStorage,'test.legacyReviewsSeeded','1');
   }
   Storage.prototype.setItem=function(key,value){
     if (key===reviewKey || key===blockKey) throw new DOMException('Storage quota exceeded','QuotaExceededError');
     return save.call(this,key,value);
   };
 },legacy);
 const root=path.resolve(__dirname,'../..');
 const contentTypes={'.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp'};
 await page.route('http://ability.test/**',async route=>{const relative=decodeURIComponent(new URL(route.request().url()).pathname);const name=path.basename(relative);if(name==='cards_data.json')return route.fulfill({json:[{cardId:'A',name:'テストA',effect:'【自】【(R)】:このユニットがアタックしたとき、相手のリアガードを1枚選び、新バインドする。'},{cardId:'B',name:'テストB',effect:'【起】【(R)】:相手のリアガードを1枚選び、新バインドする。'},{cardId:'C',name:'未対応',effect:'【起】【(R)】:未知の条件なら勝つ。'}]});const file=path.resolve(root,'.'+relative);if(fs.existsSync(file))return route.fulfill({body:fs.readFileSync(file),contentType:contentTypes[path.extname(name)]||'text/html'});return route.fulfill({status:404,body:''});});
 await page.goto('http://ability.test/VG/登録・開発/VG-Term-register.html');
 assert.equal(await page.locator('#ai-term-run').count(),0);
 const vocabTable=page.locator('#ai-vocab-table');
 await vocabTable.getByRole('button',{name:'ドライブチェック',exact:true}).waitFor();
 assert.match(await vocabTable.getByRole('row').filter({has:page.getByRole('button',{name:'【自】',exact:true})}).textContent(),/自動能力/);
 assert.match(await vocabTable.getByRole('row').filter({has:page.getByRole('button',{name:'ソウルブラスト',exact:true})}).textContent(),/ソウルから指定枚数をドロップに置く/);
 await page.locator('#ai-vocab-term').fill('秘術');
 await page.locator('#ai-vocab-meaning').fill('山札の一番上のカードを手札に加える');
 await page.locator('#ai-vocab-save').click();
 await page.locator('#ai-vocab-status').getByText(/AI用語辞書に登録しました/).waitFor();
 assert.deepEqual(await page.evaluate(()=>AbilityVocabulary.aiTerms()),[{term:'秘術',meaning:'山札の一番上のカードを手札に加える'}]);
 assert.equal(await page.evaluate(()=>AbilityVocabulary.all().some(row=>row.term==='秘術')),false);
 assert.equal(await page.locator('#ai-vocab-term').inputValue(),'');
 assert.equal(await page.locator('#ai-vocab-meaning').inputValue(),'');
 assert.match(await vocabTable.locator('tbody tr').first().textContent(),/秘術.*山札の一番上のカードを手札に加える/);
 await page.getByRole('button',{name:/テストA/}).click();assert.match(await page.locator('#ability-block-editor #ability-blockers').textContent(),/自動処理 0\/1件/);assert.equal(await page.locator('#ability-review').count(),0);assert.equal(await page.locator('.ability-candidates').count(),0);assert.equal(await page.locator('#vocab-editor').getAttribute('open'),null);assert.equal(await page.locator('#legacy-term-editor').getAttribute('open'),null);
 assert.match(await page.locator('#ability-draft-diagnostic').textContent(),/未登録の用語候補.*新バインド/);
 assert.match(await page.locator('#ability-parts').textContent(),/解釈が止まった箇所.*新バインド/);
 await page.locator('#vocab-editor summary').click();await page.locator('#vocab-term').fill('新バインド');assert.equal(await page.locator('#vocab-term').inputValue(),'新バインド');await page.locator('#vocab-meaning').fill('バインドゾーンに置く');await page.locator('#vocab-canonical').fill('バインド');await page.locator('#vocab-save').click();await page.locator('#vocab-save-status').getByText(/用語を保存しました/).waitFor();
 for(const id of ['vocab-term','vocab-meaning','vocab-canonical']) assert.equal(await page.locator('#'+id).inputValue(),'');
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 1\/1件/);
 await page.getByRole('button',{name:/テストA.*処理済み/}).waitFor();
 await page.getByRole('button',{name:/テストB/}).click();await page.locator('#vocab-term').fill('新バインド');assert.equal(await page.locator('#vocab-meaning').inputValue(),'バインドゾーンに置く');assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 1\/1件/);
 await vocabTable.getByRole('button',{name:'新バインド',exact:true}).click();
 assert.equal(await page.locator('#ai-vocab-meaning').inputValue(),'バインドゾーンに置く');
 await page.locator('#ai-vocab-meaning').fill('指定した相手のユニットをバインドゾーンに置く');
 await page.locator('#ai-vocab-save').click();
 await page.locator('#ai-vocab-status').getByText(/AI用語辞書に登録しました/).waitFor();
 assert.deepEqual(await page.evaluate(()=>AbilityVocabulary.all().find(row=>row.term==='新バインド')),{term:'新バインド',meaning:'バインドゾーンに置く',canonical:'バインド'});
 assert.match(await vocabTable.locator('tbody tr').first().textContent(),/新バインド.*指定した相手のユニットをバインドゾーンに置く/);
 assert.equal(await vocabTable.getByRole('button',{name:'新バインド',exact:true}).count(),1);
 const largeTexts=await page.evaluate(async()=>{
   if (localStorage.getItem('vanguard.abilityBlocks.v1')!==null) throw Error('Legacy migration incomplete');
   const rows=Array.from({length:6},(_,i)=>({text:'容量検証 '+i,notes:'処'.repeat(1024*1024),execution:''}));
   await AbilityBlocks.update(rows);
   return rows.map(row=>row.text);
 });
 await page.reload();await page.locator('#ability-filter').selectOption('done');await page.waitForFunction(()=>document.querySelector('#ability-card-results').textContent.includes('テストA'));assert.equal(await page.locator('#ability-card-results button').count(),1);
 const persisted=await page.evaluate(async texts=>{
   const entries=AbilityBlocks.snapshot();
   const lengths=texts.map(text=>entries.get(text)?.notes.length);
   const migrated=await BrowserData.request('vanguard.abilityBlocks','blocks',store=>store.get('旧形式から削除した能力'));
   await AbilityBlocks.update(texts.map(text=>({text,deleted:true})));
   return {lengths,migrated};
 },largeTexts);
 assert.deepEqual(persisted.lengths,Array(6).fill(1024*1024));
 assert.deepEqual(persisted.migrated,{text:'旧形式から削除した能力',deleted:true});
 assert.deepEqual(await page.evaluate(text=>AbilityBlocks.snapshot().get(text),legacy.text),legacy);
 await page.locator('#ability-filter').selectOption('all');await page.getByRole('button',{name:/未対応/}).click();assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 0\/1件/);
 const {result, reviews, legacyReviews, aiTerms}=await page.evaluate(async()=>{
   const backup=await AbilityVocabulary.exportData();
   await AbilityVocabulary.importData(backup);
   return {reviews:backup.reviews,legacyReviews:localStorage.getItem('vanguard.abilityReviews.v1'),
     aiTerms:backup.aiTerms,
     result:MissionTextCompiler.compileLine('【起】【(R)】:相手のリアガードを1枚選び、新バインドする。')};
 });
 assert.equal(reviews['以前に確認したカード'],'以前の確認記録');
 assert.equal(typeof reviews.A,'string');
 assert.equal(legacyReviews,null);
 assert.deepEqual(aiTerms,[{term:'秘術',meaning:'山札の一番上のカードを手札に加える'},{term:'新バインド',meaning:'指定した相手のユニットをバインドゾーンに置く'}]);
 assert.match(await vocabTable.getByRole('row').filter({has:page.getByRole('button',{name:'秘術',exact:true})}).textContent(),/山札の一番上のカードを手札に加える/);
 assert.equal(result.steps[0].to,'bind');assert.match(await page.locator('#ability-block-list').textContent(),/未登録・自動処理未対応/);assert.match(await page.locator('#ability-parts').textContent(),/未知の条件なら勝つ/);assert.match(await page.locator('#ability-parts').textContent(),/条件・コスト・動作/);
 assert.match(await page.locator('#ability-parts').textContent(),/発動条件・適用条件が未対応/);
 assert.equal(await page.locator('#ability-parts .ability-diagnostic pre').first().textContent(),'未知の条件なら');
 await page.locator('#ability-block-notes').fill('【起】【(R)】:そのターン中、オーダーを追加で1回プレイできる。');
 const playDiagnostic=await page.locator('#ability-draft-diagnostic').textContent();
 assert.match(playDiagnostic,/1回プレイ/);
 assert.doesNotMatch(playDiagnostic,/未登録の用語候補/);
 const dress='【オーバードレス】-「トリクスタ」', original='【自】登場した時、山札から1枚補充する。', similar='【自】登場した時、山札から2枚補充する。';
 const catalog=JSON.parse(fs.readFileSync(path.join(root,'VG/VGカードリスト/cards_data.json'),'utf8'));
 const aldarts=['DZ-BT01/083','DZ-SS22/051'].map(id=>catalog.find(card=>card.cardId===id));
 assert(aldarts.every(card=>card?.name==='熱気の刃 アルダート'));
 const vargas=catalog.filter(card=>card.name==='無双の運命者 ヴァルガ・ドラグレス');
 const varga=vargas.find(card=>card.cardId==='DZ-BT01/001');
 const koufu=catalog.find(card=>card.cardId==='DZ-BT01/082');
 const angels=catalog.filter(card=>card.name==='ペインキラー・エンジェル');
 const alpacas=['D-BT02/048','DZ-BT13/067'].map(id=>catalog.find(card=>card.cardId===id));
 const belclaires=['DZ-BT13/137','DZ-BT13/014'].map(id=>catalog.find(card=>card.cardId===id));
 const rideSelfCards=['DZ-BT01/116','DZ-BT01/112','DZ-SS22/244'].map(id=>catalog.find(card=>card.cardId===id));
 const boulderCards=['DZ-BT01/079','DZ-SS22/025'].map(id=>catalog.find(card=>card.cardId===id));
 const boulderEffect=boulderCards[0].effect.split('\n')[1];
 const bodyEffect='【起】【(V)】【ターン1回】:山札から1枚手札に補充する。\n【永】【(V)】:このユニットのパワー+5000。';
 const aiEffect='【起】【(R)】【ターン1回】:山札からカードを1枚手札に補充する。';
 const badAI='【起】【(R)】:相手のリアガードを1枚処理する。';
 const costAI='【起】【(R)】:【コスト】[【ソウルブラスト】(1)]することで、秘訣を実行する。';
 const contextAI='【起】【(R)】:容量確認用の補充をする。';
 const clarificationEffect='【起】【(R)】【ターン1回】:1枚引く。山札から1枚補充する。';
 const clarificationAI='【起】【(R)】【ターン1回】:秘術で1枚補充する。';
 const timingEffect='【自】【(R)】:登場時、1枚引く。';
 const timingEffect2='【自】【(R)】:登場時、山札から2枚補充する。';
 const cards=[
   {cardId:'D',name:'能力テストD',effect:dress+'\n'+original},
   {cardId:'E',name:'能力テストE',effect:original},
   {cardId:'F',name:'能力テストF',effect:similar},
   {cardId:'LEGACY',name:'以前の処理を登録したカード',effect:legacy.text},
   {cardId:'M',name:'検証用の魔法',cardType:'セットオーダー',orderSubtype:'魔法',grade:3,
     effect:'【起】【オーダーゾーン】:【コスト】[このカードを【レスト】させる]ことで、あなたの手札から魔法カードを1枚選び、オーダーゾーンに置く。'},
   {cardId:'G',name:'検証用ガーディアン',cardType:'ノーマルユニット',grade:1,shield:5000,
     effect:'【永】【(G)】:相手のターン中、このユニットのシールド+5000。'},
   {cardId:'AUTO',name:'コストのある自動能力',cardType:'ノーマルユニット',grade:2,
     effect:'【自】:このユニットが(R)に登場した時、【コスト】[手札から1枚捨てる]ことで、2枚引く。'},
   {cardId:'TARGET',name:'対象を選ぶ自動能力',cardType:'ノーマルユニット',grade:2,power:10000,
     effect:'【自】:このユニットが(R)に登場した時、あなたのユニットを1枚選び、そのターン中、パワー+5000。'},
   {cardId:'BODY',name:'本文登録テスト',cardType:'ノーマルユニット',grade:2,power:10000,effect:bodyEffect},
   {cardId:'BODY2',name:'本文登録テスト別版',cardType:'ノーマルユニット',grade:2,power:10000,effect:bodyEffect},
   {cardId:'AI',name:'AI変換テスト',cardType:'ノーマルユニット',grade:2,power:10000,effect:aiEffect},
   {cardId:'AI_BAD',name:'AI検証エラーテスト',cardType:'ノーマルユニット',grade:2,power:10000,effect:badAI},
   {cardId:'AI_COST',name:'AIコスト検証テスト',cardType:'ノーマルユニット',grade:2,power:10000,effect:costAI},
   {cardId:'AI_CONTEXT',name:'AI容量再試行テスト',cardType:'ノーマルユニット',grade:2,power:10000,effect:contextAI},
   {cardId:'CLARIFY',name:'補足テスト',cardType:'ノーマルユニット',grade:2,power:10000,effect:clarificationEffect},
   {cardId:'CLARIFY2',name:'補足テスト別版',cardType:'ノーマルユニット',grade:2,power:10000,effect:clarificationEffect},
   {cardId:'CLARIFY_AI',name:'AI補足テスト',cardType:'ノーマルユニット',grade:2,power:10000,effect:clarificationAI},
   {cardId:'TIMING',name:'発動タイミング登録テスト',cardType:'ノーマルユニット',grade:2,power:10000,effect:timingEffect},
   {cardId:'TIMING2',name:'発動タイミング共通テスト',cardType:'ノーマルユニット',grade:2,power:10000,effect:timingEffect2},
   {cardId:'V-TEST/001',name:'クラン絞り込み用',cardType:'ノーマルユニット',grade:'3',clan:'ロイヤルパラディン',nation:'なし',regulations:['V']},
   ...aldarts,...vargas,koufu,...angels,...alpacas,...belclaires,...rideSelfCards,...boulderCards
 ];
 await page.evaluate(text=>AbilityBlocks.update([{text,notes:text,execution:'',clarifications:[{
   fragment:'そのバトル中、このユニットのパワー+5000し、そのバトル終了時、このユニットを退却させ、1枚引く。',explanation:'アタックしてる時だけパワー+5000。'}]}]),boulderEffect);
 await page.locator('#ability-card-file').setInputFiles({name:'cards.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(cards))});
 const results=page.locator('#ability-card-results');
 await results.getByRole('button',{name:/DZ-BT01\/001/}).waitFor();
 const filterGroup=(id,label)=>page.locator(id).getByRole('button',{name:label,exact:true});
 await filterGroup('#ability-regulation-buttons','Dスタンダード').click();
 await filterGroup('#ability-affiliation-buttons','ドラゴンエンパイア').click();
 await filterGroup('#ability-grade-buttons','3').click();
 await filterGroup('#ability-type-buttons','ノーマルユニット').click();
 assert.equal(await results.getByRole('button',{name:/ヴァルガ・ドラグレス.*処理済み/}).count(),3);
 assert.equal(await results.getByRole('button',{name:/アルダート/}).count(),0);
 assert.equal(await filterGroup('#ability-trigger-buttons','クリティカル').isDisabled(),true);
 assert.match(await page.locator('#ability-pack-filter option[value="DZ-BT01"]').textContent(),/運命大戦/);
 await page.locator('#ability-pack-filter').selectOption('DZ-BT01');
 assert.equal(await results.getByRole('button').count(),1);
 const search=page.locator('#ability-card-search');
 await search.fill('そのバトル終了時');
 assert.equal(await results.getByRole('button').count(),1);
 await page.locator('#ability-card-name-only').check();
 assert.equal(await results.getByRole('button').count(),0);
 await page.locator('#ability-card-name-only').uncheck();
 await results.getByRole('button',{name:/DZ-BT01\/001/}).click();
 const field=page.locator('#ability-block-notes');
 await page.waitForFunction(()=>{
   const {top,bottom}=document.querySelector('#ability-block-notes').getBoundingClientRect();
   return scrollY > 0 && top >= 0 && bottom <= innerHeight;
 },{},{timeout:3000});
 assert.equal(await field.evaluate(el=>el.placeholder),'');
 assert.match(await field.inputValue(),/そのバトルの終了時にスタンド/);
 assert.match(await page.locator('.ability-input-example').textContent(),/前列のリアガードすべてを退却.*ドライブ－2/);
 await page.locator('#ability-block-list').getByRole('button',{name:/ディヴァインスキル/}).click();
 assert.match(await field.inputValue(),/4ダメ以上でこのターン2回目以降/);
 await page.getByRole('button',{name:'条件をリセット'}).click();
 await filterGroup('#ability-regulation-buttons','Vスタンダード').click();
 assert.equal(await page.locator('#ability-affiliation-label').textContent(),'クラン');
 await filterGroup('#ability-affiliation-buttons','ロイヤルパラディン').click();
 assert.equal(await results.getByRole('button',{name:/クラン絞り込み用/}).count(),1);
 assert.equal(await results.getByRole('button').count(),1);
 await page.getByRole('button',{name:'条件をリセット'}).click();
 await page.getByRole('button',{name:/能力テストD/}).click();
 await page.locator('#ability-block-notes').fill('指定ユニットに重ねる。');
 await page.locator('#ability-block-save').click();
 await page.getByText('保存しました。同じ能力文のカードにも反映されました。').waitFor();
 await page.locator('#ability-block-list').getByRole('button',{name:original}).click();
 await page.locator('#ability-block-notes').fill('登場した時に山札から1枚引く。');
 await page.locator('#ability-block-save').click();
 await page.getByText('保存しました。同じ能力文のカードにも反映されました。').waitFor();
 assert.match(await page.locator('#ability-block-match').textContent(),/2件/);
 await page.getByRole('button',{name:/能力テストE/}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),'登場した時に山札から1枚引く。');
 assert.match(await page.locator('#ability-block-list').textContent(),/登録済み・自動処理未対応/);
 assert.match(await results.getByRole('button',{name:/能力テストE/}).textContent(),/未処理/);
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 0\/1件/);
 assert.match(await page.locator('#ability-input-plan').textContent(),/メモとして保存できます/);
 await page.getByRole('button',{name:/能力テストF/}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),'');
 await page.locator('#ability-similar summary').first().click();
 await page.getByRole('button',{name:'処理案として入力'}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),'登場した時に山札から1枚引く。');
 await page.evaluate(async () => {
   AbilityVocabulary.save({term:'補充',meaning:'山札から指定枚数を引く',canonical:'補充'});
   const action={name:'山札の一番上を手札へ移す',aliases:[],number:'fixed',amount:1,
     steps:[{op:'move',source:'deck',destination:'hand',face:'any',selection:'top'}]};
   AbilityTerms.save([...(await AbilityTerms.load()),action]);
   globalThis.contextRetries=[];
   let sessionNumber=0;
   Object.defineProperty(globalThis,'LanguageModel',{configurable:true,value:{availability:async()=>'available',create:async createOptions=>{
     const sessionId=++sessionNumber;
     const system=createOptions.initialPrompts?.[0];
     const checkRules=()=>{
       if(system?.role!=='system') throw Error('Expected base rules before ability interpretation');
       const background=JSON.parse(system.content.split('\n').find(line=>line.startsWith('{')));
       const terms=background.登録されている用語辞書;
       if (!background.基本ルール.some(line=>line.includes('スタンド→ドロー→ライド')) ||
           !background.基本ルール.some(line=>line.includes('セットオーダー') && line.includes('プレイ回数に含めない')) ||
           !terms.some(row=>row.term==='ソウルブラスト') ||
           !terms.some(row=>row.term==='ドライブチェック' && row.meaning.includes('手札に加える')) ||
           !terms.some(row=>row.term==='補充' && row.meaning==='山札から指定枚数を引く' && row.canonical==='補充') ||
           !terms.some(row=>row.term==='新バインド' && row.meaning==='指定した相手のユニットをバインドゾーンに置く' && row.canonical==='バインド') ||
           !terms.some(row=>row.term==='秘術' && row.meaning==='山札の一番上のカードを手札に加える' && row.canonical==='秘術') ||
           !background.登録されている用語処理.some(row=>row.name===action.name && JSON.stringify(row.steps)===JSON.stringify(action.steps))) throw Error('Expected all current rules and registered terms');
     };
     return {
     prompt:async (prompt,options) => {
       if (prompt.includes('容量確認用の補充をする')) {
         const context=JSON.parse(prompt.split('\n').find(line=>line.startsWith('{')));
         const background=JSON.parse(system.content.split('\n').find(line=>line.startsWith('{')));
         contextRetries.push({sessionId,examples:context.表記例.length,terms:background.登録されている用語辞書.map(row=>row.term)});
         if(contextRetries.length<3) {checkRules();throw Error('The response size exceeded the remaining available context.');}
         if(!background.登録されている用語辞書.some(row=>row.term==='補充') || background.登録されている用語辞書.some(row=>row.term==='ソウルブラスト'))throw Error('Expected relevant terms after capacity fallback');
         return JSON.stringify({execution:'【起】【(R)】:1枚引く。',reason:''});
       }
       checkRules();
       if (options?.responseConstraint) {
         if (prompt.includes('秘訣を実行する') || prompt.includes('原文のコストと一致しません')) {
           return JSON.stringify({execution:'【起】【(R)】:【コスト】[【カウンターブラスト】(1)]することで、1枚引く。',reason:''});
         }
         if (prompt.includes('秘術で1枚補充する')) {
           const context=JSON.parse(prompt.split('\n').find(line=>line.startsWith('{')));
           if (context.未対応箇所の補足[0]?.該当箇所!=='秘術で1枚補充する。' || context.未対応箇所の補足[0]?.意味と処理!=='山札の一番上のカードを1枚手札に加える') throw Error('Expected fragment and explanation in AI prompt');
           if (!context.登録済みの共通用語.some(row=>row.term==='秘術' && row.meaning==='山札の一番上のカードを手札に加える')) throw Error('Expected a term-only registration in targeted AI context');
           return JSON.stringify({execution:'【起】【(R)】【ターン1回】:1枚引く。',reason:''});
         }
         if (prompt.includes('山札からカードを1枚手札に補充する')) {
           const context=JSON.parse(prompt.split('\n').find(line=>line.startsWith('{')));
           if (!context.登録済みの共通用語.some(row=>row.term==='補充' && row.meaning==='山札から指定枚数を引く') ||
               !context.登録済みの用語処理.some(row=>row.name==='山札の一番上を手札へ移す') ||
               context.登録済みの共通用語.some(row=>row.term==='カウンターチャージ')) throw Error('Expected relevant registered terms in AI conversion');
           return JSON.stringify({execution:'【起】【(R)】【ターン1回】:山札から1枚引く。',reason:''});
         }
         if (prompt.includes('相手のリアガードを1枚処理する') || prompt.includes('前の能力文を実行できません')) {
           return JSON.stringify({execution:'【起】【(V)】:相手のリアガードを1枚選び、退却させる。',reason:''});
         }
         return JSON.stringify({execution:'',reason:'未対応の処理'});
       }
       if (!prompt.includes('2枚補充する') || !prompt.includes('1枚補充する')) throw Error('Expected source and example');
       const context=JSON.parse(prompt.split('\n').find(line=>line.startsWith('{')));
       if (!context.登録済みの共通用語.some(row=>row.term==='補充' && row.meaning==='山札から指定枚数を引く')) throw Error('Expected registered term in AI suggestion');
       return '山札から2枚引く。';
     },
     destroy(){}
   };}}});
 });
 await page.locator('#ability-generate').click();
 await page.getByRole('button',{name:'AIの処理案を入力'}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),'山札から2枚引く。');
 assert.equal(await page.evaluate(text=>AbilityBlocks.snapshot().has(text),similar),false);
 assert.match(await vocabTable.getByRole('row').filter({has:page.getByRole('button',{name:'スタンド',exact:true})}).textContent(),/縦向きの状態にする/);
 const aldartNotes='後攻でライドされた時に1枚引く。';
 await page.getByRole('button',{name:/DZ-BT01\/083/}).click();
 await page.locator('#ability-block-notes').fill(aldartNotes);
 assert.match(await page.locator('#ability-input-plan').textContent(),/メモとして保存し、ファイトではカードの原文を使います/);
 await page.locator('#ability-block-save').click();
 const preview=page.locator('#ability-preview[open]');
 const demo=page.frameLocator('#ability-preview iframe');
 const demoRun=demo.locator('#ability-demo-run');
 const demoResult=page.locator('#ability-preview-status');
 await preview.waitFor();
 await demo.locator('.battle-background').evaluate(image=>image.decode());
 await demo.getByAltText('熱気の刃 アルダート',{exact:true}).first().waitFor();
 assert.equal(await demo.locator('#ability-demo-controls').isVisible(),true);
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.equal(await demo.locator('#detail[open]').count(),0);
 assert.match(await page.locator('#ability-preview-changes').textContent(),/山札 → 手札.*自分の手札 2枚 → 3枚/);
 assert.equal(await demo.locator('#hand > button').count(),3);
 await demo.locator('#ability-demo-reset').click();
 await demo.locator('#ability-demo-turn').selectOption({label:'先攻'});
 await demoRun.click();
 await demoResult.getByText('この盤面では能力が発動しませんでした。',{exact:true}).waitFor();
 assert.equal(await demo.locator('#hand > button').count(),2);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await preview.waitFor({state:'hidden'});
 await page.getByRole('button',{name:/DZ-SS22\/051/}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),aldartNotes);
 assert.match(await page.locator('#ability-parts').textContent(),/処理内容は保存済み.*原文から発動条件と処理を読み取れます/);
 assert.doesNotMatch(await page.locator('#ability-parts').textContent(),/発動タイミングが未対応/);
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 1\/1件/);
 assert.match(await results.getByRole('button',{name:/DZ-SS22\/051/}).textContent(),/処理済み/);
 await page.locator('#ability-block-preview').click();
 await demoRun.waitFor();
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await page.getByRole('button',{name:/能力テストE/}).click();
 const execution='【起】【(V)】:【コスト】[手札から1枚捨てる]ことで、山札から2枚引く。';
 assert.equal(await page.locator('#ability-block-form #ability-block-notes').count(),1);
 assert.equal(await page.locator('#ability-draft-diagnostic textarea').count(),1);
 await page.getByRole('button',{name:'原文を入力',exact:true}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),original);
 await page.locator('#ability-block-notes').fill(execution);
 assert.match(await page.locator('#ability-input-plan').textContent(),/この欄の能力文を使います/);
 await page.locator('#ability-block-save').click();
 await demoRun.click();
 assert.deepEqual(await page.evaluate(text=>AbilityBlocks.snapshot().get(text),original),{text:original,notes:execution,execution});
 const cost=demo.locator('#detail[open]');
 await cost.getByText('ドロップに置くカード 1/1',{exact:true}).waitFor();
 await cost.getByRole('button',{name:'検証用ガーディアン',exact:true}).first().click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/手札 → ドロップ.*山札 → 手札.*自分の手札 3枚 → 4枚/);
 await page.setViewportSize({width:390,height:844});
 assert.equal(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await page.setViewportSize({width:1280,height:900});
 await results.getByRole('button',{name:/本文登録テスト \/ BODY/}).click();
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 1\/2件/);
 await page.locator('#ability-block-notes').fill('山札から1枚引く');
 assert.match(await page.locator('#ability-input-plan').textContent(),/この欄の能力文を使います/);
 await page.locator('#ability-block-save').click();
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/自分の手札 2枚 → 3枚/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 2\/2件/);
 assert.equal(await results.getByRole('button',{name:/本文登録テスト.*処理済み/}).count(),2);
 assert.equal(await page.evaluate(effect=>MissionTextCompiler.compile(effect,AbilityBlocks.snapshot())[0].once,bodyEffect),true);
 await results.getByRole('button',{name:/本文登録テスト別版/}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),'山札から1枚引く');
 assert.match(await page.locator('#ability-block-list').textContent(),/登録済み・自動処理可/);
 await results.getByRole('button',{name:/発動タイミング登録テスト/}).click();
 const selectedTiming='このユニットが(R)に登場した時';
 assert.equal(await page.locator('#ability-timing-settings').getAttribute('open'),'');
 assert.equal(await page.locator('#ability-timing-phrase').inputValue(),'登場時');
 await page.locator('#ability-timing-event').selectOption(selectedTiming);
 await page.locator('#ability-timing-save').click();
 await page.locator('#ability-timing-status').getByText(/発動タイミングを保存しました/).waitFor();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),'');
 assert.deepEqual(await page.evaluate(text=>AbilityBlocks.snapshot().get(text),timingEffect),
   {text:timingEffect,notes:'',execution:'',timing:{phrase:'登場時',canonical:selectedTiming}});
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 1\/1件/);
 await page.locator('#ability-block-preview').click();
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/自分の手札 2枚 → 3枚/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await results.getByRole('button',{name:/発動タイミング共通テスト/}).click();
 assert.equal(await page.locator('#ability-timing-event').inputValue(),selectedTiming);
 assert.doesNotMatch(await page.locator('#ability-parts').textContent(),/発動タイミングが未対応/);
 await page.locator('#ability-block-notes').fill('2枚引く。');
 assert.match(await page.locator('#ability-input-plan').textContent(),/この欄の能力文を使います/);
 await page.locator('#ability-block-save').click();
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/自分の手札 2枚 → 4枚/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 1\/1件/);
 await results.getByRole('button',{name:/DZ-BT13\/137/}).click();
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 1\/1件/);
 await page.locator('#ability-timing-settings summary').click();
 await page.locator('#ability-timing-event').selectOption('このユニットがライドされた時');
 assert.equal(await page.locator('#ability-ride-name').inputValue(),'ベルクレア');
 assert.equal(await page.locator('#ability-ride-name-mode').inputValue(),'contains');
 assert.equal(await page.locator('#ability-ride-grade').inputValue(),'3');
 assert.equal(await page.locator('#ability-ride-grade-mode').inputValue(),'exact');
 await page.locator('#ability-timing-save').click();
 await page.locator('#ability-timing-status').getByText(/発動タイミングを保存しました/).waitFor();
 await page.locator('#ability-block-notes').fill(belclaires[0].effect);
 await page.locator('#ability-block-save').click();
 await demoRun.waitFor();
 assert.match(await demoRun.textContent(),/悠久の大魔法師 ベルクレアにライドする/);
 await demoRun.click();
 await demo.getByRole('button',{name:'能力を使う',exact:true}).click();
 await cost.getByRole('heading',{name:/山札の上から7枚/}).waitFor();
 assert.equal(await cost.locator('.card-option').count(),7);
 await cost.locator('.card-option').first().click();
 await cost.getByRole('heading',{name:/1\/2枚/}).waitFor();
 assert.equal(await cost.locator('.card-option').count(),6);
 await cost.locator('.card-option').first().click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/自分のドロップ 0枚 → 2枚/);
 assert.match(await page.locator('#ability-preview-changes').textContent(),/山札をシャッフル/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await results.getByRole('button',{name:/DZ-BT01\/116/}).click();
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 2\/2件/);
 const selfCallNotes='このカードが躍進の騎士アゼンシオルにライドされたとき、このカードをソウルからリアガードサークルにコールする。';
 await page.locator('#ability-block-notes').fill(selfCallNotes);
 assert.match(await page.locator('#ability-input-plan').textContent(),/追加効果を含めた原文全体/);
 await page.locator('#ability-block-save').click();
 await demoRun.waitFor();
 assert.match(await demoRun.textContent(),/躍進の騎士 アゼンシオルにライドする/);
 await demoRun.click();
 await demo.getByRole('button',{name:'能力を使う',exact:true}).click();
 await demo.getByRole('button',{name:'左前列にコール',exact:true}).click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 const selfCallChanges=await page.locator('#ability-preview-changes').textContent();
 assert.match(selfCallChanges,/風巻の斥候 ベンテスタ\s*ソウル → 左前列/);
 assert.match(selfCallChanges,/山札 → ソウル/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await results.getByRole('button',{name:/DZ-SS22\/244/}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),selfCallNotes);
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 2\/2件/);
 await results.getByRole('button',{name:/AI変換テスト/}).click();
 const aiNotes='メインフェイズにリアガードの能力で山札の一番上を手札へ移す。ターン1回。';
 await page.locator('#ability-block-notes').fill(aiNotes);
 await page.locator('#ability-block-save').click();
 await demoRun.waitFor();
 assert.equal(await page.locator('#ability-preview-execution-label').textContent(),'AIで解釈した実行文');
 assert.equal(await page.locator('#ability-preview-notes').textContent(),aiNotes);
 assert.deepEqual(await page.evaluate(text=>AbilityBlocks.snapshot().get(text),aiEffect),
   {text:aiEffect,notes:aiNotes,execution:'【起】【(R)】【ターン1回】:山札から1枚引く。',ai:true});
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/自分の手札 2枚 → 3枚/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 assert.match(await page.locator('#ability-input-plan').textContent(),/AIで解釈した実行文/);
 assert.match(await results.getByRole('button',{name:/AI変換テスト/}).textContent(),/処理済み/);
 await results.getByRole('button',{name:/^補足テスト \/ CLARIFY\b/}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),'');
 await page.locator('#ability-draft-diagnostic textarea').fill('山札から1枚引く');
 await page.locator('#ability-draft-diagnostic').getByRole('button',{name:'補足を保存して再判定'}).click();
 await demoRun.waitFor();
 assert.deepEqual(await page.evaluate(text=>AbilityBlocks.snapshot().get(text).clarifications,clarificationEffect),[{fragment:'山札から1枚補充する。',explanation:'山札から1枚引く'}]);
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/自分の手札 2枚 → 4枚/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await results.getByRole('button',{name:/補足テスト別版/}).click();
 assert.equal(await page.locator('#ability-clarifications textarea').inputValue(),'山札から1枚引く');
 await results.getByRole('button',{name:/AI補足テスト/}).click();
 await page.locator('#ability-draft-diagnostic textarea').fill('山札の一番上のカードを1枚手札に加える');
 await page.locator('#ability-draft-diagnostic').getByRole('button',{name:'補足を保存して再判定'}).click();
 await demoRun.waitFor();
 assert.equal(await page.evaluate(text=>AbilityBlocks.snapshot().get(text).ai,clarificationAI),true);
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/自分の手札 2枚 → 3枚/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await results.getByRole('button',{name:/AI検証エラーテスト/}).click();
 await page.locator('#ability-block-notes').fill('相手の前列を選んで退却させる。');
 await page.locator('#ability-block-save').click();
 await page.locator('#ability-block-status').getByText(/AI変換：原文の発動形式/).waitFor();
 assert.equal(await page.evaluate(text=>AbilityBlocks.snapshot().get(text).execution,badAI),'');
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 0\/1件/);
 await results.getByRole('button',{name:/AIコスト検証テスト/}).click();
 await page.locator('#ability-block-notes').fill('ソウルブラストで山札の一番上のカードを手札へ移す。');
 await page.locator('#ability-block-save').click();
 await page.locator('#ability-block-status').getByText(/原文のコストと一致しません/).waitFor();
 assert.equal(await page.evaluate(text=>AbilityBlocks.snapshot().get(text).execution,costAI),'');
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 0\/1件/);
 await results.getByRole('button',{name:/AI容量再試行テスト/}).click();
 await page.locator('#ability-block-notes').fill('手札を1枚補充する。');
 await page.locator('#ability-block-save').click();
 await demoRun.waitFor();
 const retries=await page.evaluate(()=>contextRetries);
 assert.equal(retries.length,3);
 assert.equal(new Set(retries.map(row=>row.sessionId)).size,3);
 assert.deepEqual(retries.map(row=>row.examples),[4,1,0]);
 assert.equal(await page.evaluate(text=>AbilityBlocks.snapshot().get(text).ai,contextAI),true);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await results.getByRole('button',{name:/DZ-BT01\/079/}).click();
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 2\/2件/);
 await page.locator('#ability-block-list').getByRole('button',{name:/ヴァンガードにアタックした時/}).click();
 assert.equal(await page.locator('#ability-clarifications textarea').inputValue(),'アタックしてる時だけパワー+5000。');
 await page.locator('#ability-block-save').click();
 await demoRun.waitFor();
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 const boulderChanges=await page.locator('#ability-preview-changes').textContent();
 assert.match(boulderChanges,/そのバトル中のボルダーアクス・ドラゴンのパワー 10000 → 15000/);
 assert.match(boulderChanges,/ボルダーアクス・ドラゴン\s*左前列 → ドロップ/);
 assert.match(boulderChanges,/山札 → 手札/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await page.getByRole('button',{name:/検証用の魔法/}).click();
 await page.locator('#ability-block-notes').fill('レストして魔法を手札から1枚置く。');
 await page.locator('#ability-block-save').click();
 await demoRun.click();
 await demo.getByRole('button',{name:/確認用の魔法 1（手札）/}).click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/手札 → オーダーゾーン.*オーダーゾーン 1枚 → 2枚.*レストしたオーダー 0枚 → 1枚/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await page.getByRole('button',{name:/検証用ガーディアン/}).click();
 await page.locator('#ability-block-notes').fill('相手ターンにシールドを5000増やす。');
 await page.locator('#ability-block-save').click();
 await demo.locator('#ability-demo-turn').selectOption({label:'相手のターン'});
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/シールド 5000 → 10000/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await results.getByRole('button',{name:/D-BT02\/048/}).click();
 await page.locator('#ability-block-notes').fill(alpacas[0].effect);
 assert.match(await page.locator('#ability-input-plan').textContent(),/原文で自動処理できます/);
 await page.locator('#ability-block-save').click();
 await demo.locator('#ability-demo-turn').selectOption('opponent');
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/シールド 15000 → 20000/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await results.getByRole('button',{name:/DZ-BT13\/067/}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),alpacas[0].effect);
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 1\/1件/);
 await results.getByRole('button',{name:/コウフウ/}).click();
 await page.locator('#ability-block-notes').fill('リアガードサークルかガーディアンサークルにこのカードがある時ヴァンガードがヴァルガを含むグレード3以上ならこのユニットのパワー+5000/シールド+5000。相手ターンも有効');
 assert.match(await page.locator('#ability-input-plan').textContent(),/短い説明と原文の処理が一致/);
 await page.locator('#ability-block-save').click();
 await demo.locator('.unit[data-unit-side="player"][data-unit-slot="vanguard"]').getByAltText(/ヴァルガ/).waitFor();
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/パワー 8000 → 13000/);
 await demo.locator('#ability-demo-zone').selectOption('guardian');
 await demo.locator('#ability-demo-turn').selectOption('opponent');
 await demoRun.click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/シールド 5000 → 10000/);
 assert.match(await page.locator('#ability-preview-changes').textContent(),/パワー 8000 → 13000/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await results.getByRole('button',{name:/D-BT01\/021/}).click();
 const boostNotes='このユニットがブーストしたバトル終了時、ソウルブラスト1することと自身を退却させることで山札の上から1枚引く。';
 await page.locator('#ability-block-notes').fill(boostNotes);
 assert.match(await page.locator('#ability-input-plan').textContent(),/短い説明と原文の処理が一致/);
 await page.locator('#ability-block-save').click();
 await demoRun.click();
 const boostConfirm=demo.getByRole('button',{name:'能力を使う',exact:true});
 await boostConfirm.waitFor();
 assert.equal(await demo.locator('[data-unit-side="player"][data-unit-slot="backLeft"]').evaluate(el=>el.classList.contains('rested')),true);
 assert.equal(await demo.locator('[data-unit-side="player"][data-unit-slot="frontLeft"]').evaluate(el=>el.classList.contains('rested')),true);
 await boostConfirm.click();
 await cost.getByText('ドロップに置くカード 1/1',{exact:true}).waitFor();
 await cost.locator('.card-option').click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/自分のソウル 1枚 → 0枚/);
 assert.match(await page.locator('#ability-preview-changes').textContent(),/自分のドロップ 0枚 → 2枚/);
 assert.match(await page.locator('#ability-preview-changes').textContent(),/自分の手札 2枚 → 3枚/);
 assert.equal(await demo.locator('[data-unit-side="player"][data-unit-slot="backLeft"]').count(),0);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await results.getByRole('button',{name:/DZ-SS22\/248/}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),boostNotes);
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 1\/1件/);
 await page.getByRole('button',{name:/コストのある自動能力/}).click();
 await page.locator('#ability-block-notes').fill('登場時に手札を1枚捨て、2枚引く。');
 await page.locator('#ability-block-save').click();
 await demoRun.click();
 const confirm=demo.locator('#detail.card-dialog[open]');
 const use=confirm.getByRole('button',{name:'能力を使う',exact:true});
 await use.waitFor();
 assert.equal(await use.textContent(),'');
 assert((await use.locator('img').boundingBox()).height>240);
 assert.equal(await confirm.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
 assert.equal(await confirm.evaluate(el=>getComputedStyle(el,'::backdrop').backgroundColor),'rgb(0, 0, 0)');
 await confirm.getByRole('button',{name:'使わない',exact:true}).click();
 await demoResult.getByText('能力を使わずに進めました。',{exact:true}).waitFor();
 assert.doesNotMatch(await page.locator('#ability-preview-changes').textContent(),/山札 → 手札/);
 await demo.locator('#ability-demo-reset').click();
 await demoRun.click();
 await use.locator('img').click();
 await cost.waitFor();
 assert.equal(await cost.evaluate(el=>getComputedStyle(el,'::backdrop').backgroundColor),'rgb(0, 0, 0)');
 await cost.getByRole('button',{name:'検証用ガーディアン',exact:true}).first().click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.match(await page.locator('#ability-preview-changes').textContent(),/手札 → ドロップ.*山札 → 手札/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await page.getByRole('button',{name:/対象を選ぶ自動能力/}).click();
 await page.locator('#ability-block-notes').fill('登場時にユニットを1枚選んでパワーを5000増やす。');
 await page.locator('#ability-block-save').click();
 await demoRun.click();
 await use.click();
 const targets=demo.getByRole('dialog',{name:'パワーを上げるユニット'});
 await targets.waitFor();
 assert.equal(await targets.evaluate(el=>getComputedStyle(el,'::backdrop').backgroundColor),'rgba(0, 0, 0, 0)');
 assert.equal(await targets.locator('.ability-target-hit img').count(),0);
 const boardCard=demo.locator('.unit[data-card-id="TARGET"] .unit-face');
 const rect=await boardCard.boundingBox();
 await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 assert.equal(await confirm.count(),0);
 assert.match(await page.locator('#ability-preview-changes').textContent(),/パワー 10000 → 15000/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await page.getByRole('button',{name:/以前の処理を登録したカード/}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),legacy.notes);
 assert.equal(await page.locator('#ability-draft-legacy-text').textContent(),legacy.execution);
 assert.match(await page.locator('#ability-input-plan').textContent(),/保存済みの実行文を使います/);
 await page.locator('#ability-block-notes').fill('以前のメモを編集しました。');
 await page.locator('#ability-block-save').click();
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 assert.equal((await page.evaluate(text=>AbilityBlocks.snapshot().get(text),legacy.text)).execution,legacy.execution);
 await page.getByRole('button',{name:'登録済みの実行文を外す'}).click();
 assert.match(await page.locator('#ability-input-plan').textContent(),/メモとして保存できます/);
 await page.locator('#ability-block-save').click();
 await page.waitForFunction(text=>AbilityBlocks.snapshot().get(text)?.execution==='',legacy.text);
 const shortVarga='アタック時にCB1でお互いの前列を全部退却してパワー＋10000、そのバトルの終了時にスタンドしてドライブ－2ね。';
 await page.getByRole('button',{name:/DZ-BT01\/001/}).click();
 await page.locator('#ability-block-notes').fill(shortVarga.replace('CB1','CB2'));
 assert.match(await page.locator('#ability-input-plan').textContent(),/カードの原文に違いがあります/);
 await page.locator('#ability-block-notes').fill(shortVarga);
 assert.match(await page.locator('#ability-input-plan').textContent(),/原文の発動条件と回数制限も適用/);
 await page.locator('#ability-block-save').click();
 await page.emulateMedia({reducedMotion:'no-preference'});
 await demoRun.waitFor();
 const arena=demo.locator('.arena');
 await arena.evaluate(board=>{
   const stages=[];
   const observer=new MutationObserver(()=>{
     const unit=board.querySelector('[data-unit-side="player"][data-unit-slot="vanguard"]');
     const face=unit?.querySelector('.unit-face');
     const turns=(face?.getAnimations() || []).map(animation=>
       animation.effect.getKeyframes().map(frame=>frame.transform).join(' '));
     const banner=board.querySelector('#phase-banner:not([hidden]) strong');
     stages.push({
       rested:unit?.classList.contains('rested'),
       restMotion:turns.includes('rotate(0deg) rotate(90deg)'),
       standMotion:turns.includes('rotate(90deg) rotate(0deg)'),
       arrow:!!board.querySelector('.attack-arrow'),
       banner:banner?.textContent,
       flying:board.querySelectorAll('.ability-card-flight').length,
       front:board.querySelectorAll('[data-unit-slot="frontLeft"],[data-unit-slot="frontRight"]').length,
       drops:board.querySelectorAll('.board-pile.drop').length
     });
   });
   observer.observe(board,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden']});
   window.readVargaStages=()=>{observer.disconnect();return stages;};
 });
 await demoRun.click();
 await use.click();
 await cost.getByRole('heading',{name:'裏向きにするダメージ 1/1'}).waitFor();
 await cost.locator('.card-option').click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 const vargaChanges=await page.locator('#ability-preview-changes').textContent();
 assert.match(vargaChanges,/自分のドロップ 0枚 → 2枚/);
 assert.match(vargaChanges,/相手のドロップ 0枚 → 2枚/);
 assert.match(vargaChanges,/自分の裏向きのダメージ 0枚 → 1枚/);
 assert.match(vargaChanges,/パワー 13000 → 23000/);
 assert.match(vargaChanges,/ドライブ 2 → 0/);
 assert.match(vargaChanges,/自分のヴァンガードがスタンドしました/);
 const stages=await arena.evaluate(()=>window.readVargaStages());
 const attackStage=stages.findIndex(stage=>stage.rested&&stage.restMotion&&stage.arrow);
 const retireStage=stages.findIndex(stage=>stage.flying===4&&stage.front===0&&stage.drops===0);
 const endStage=stages.findIndex(stage=>stage.banner==='アタック終了'&&stage.rested&&!stage.arrow&&stage.front===0&&stage.drops===2);
 const standStage=stages.findIndex(stage=>stage.standMotion&&!stage.rested);
 assert.ok(attackStage>=0 && attackStage<retireStage && retireStage<endStage && endStage<standStage,
   JSON.stringify({attackStage,retireStage,endStage,standStage}));
 await page.emulateMedia({reducedMotion:'reduce'});
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await page.getByRole('button',{name:'原文を入力',exact:true}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),varga.effect.split('\n')[0]);
 await page.locator('#ability-block-save').click();
 await demoRun.waitFor();
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 await page.locator('#ability-block-list').getByRole('button',{name:/ディヴァインスキル/}).click();
 await page.getByRole('button',{name:'原文を入力',exact:true}).click();
 assert.equal(await page.locator('#ability-block-notes').inputValue(),varga.effect.split('\n')[1]);
 assert.match(await page.locator('#ability-blockers').textContent(),/自動処理 2\/2件/);
 const shortDivine='グレード3以上にアタックしたバトル終了時、相手4ダメ以上でこのターン2回目以降ならCB1でスタンドしてそのターン中ドライブ＋2';
 await page.locator('#ability-block-notes').fill(shortDivine.replace('2回目','3回目'));
 assert.match(await page.locator('#ability-input-plan').textContent(),/カードの原文に違いがあります/);
 await page.locator('#ability-block-notes').fill(shortDivine);
 assert.match(await page.locator('#ability-input-plan').textContent(),/原文の発動条件と回数制限も適用/);
 await page.locator('#ability-block-save').click();
 await demoResult.getByText(/相手のダメージ4枚で、このユニットの2回目のバトル終了時/).waitFor();
 await demoRun.click();
 await use.click();
 await cost.getByRole('heading',{name:'裏向きにするダメージ 1/1'}).waitFor();
 await cost.locator('.card-option').click();
 await demoResult.getByText('能力を処理しました。',{exact:true}).waitFor();
 const divineChanges=await page.locator('#ability-preview-changes').textContent();
 assert.match(divineChanges,/自分の裏向きのダメージ 0枚 → 1枚/);
 assert.match(divineChanges,/ドライブ 2 → 4/);
 assert.match(divineChanges,/自分のヴァンガードがスタンドしました/);
 await preview.getByRole('button',{name:'登録画面に戻る'}).click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 const publication=await page.evaluate(async()=>{
   const text='公開中に編集される能力', removed='公開で削除する能力';
   const row={text,notes:'公開時の内容',execution:''};
   const edited={...row,notes:'公開中の新しい内容'};
   await AbilityBlocks.update([row,{text:removed,deleted:true}]);
   const originalPublish=JsonPublisher.publish;
   const publishedRows=[];
   try {
     JsonPublisher.publish=async(path,prepare)=>{
       publishedRows.push(...prepare([{text:removed,notes:'旧公開内容',execution:''}]));
       await AbilityBlocks.update([edited]);
       return publishedRows;
     };
     await AbilityBlocks.publish();
     const pending=await BrowserData.request('vanguard.abilityBlocks','blocks',store=>store.getAll());
     return {published:publishedRows.find(row=>row.text===text),removed:publishedRows.some(row=>row.text===removed),pending};
   } finally { JsonPublisher.publish=originalPublish; }
 });
 assert.equal(publication.published.notes,'公開時の内容');
 assert.equal(publication.removed,false);
 assert.deepEqual(publication.pending,[{text:'公開中に編集される能力',notes:'公開中の新しい内容',execution:''}]);
 assert.deepEqual(errors,[]);
 console.log('PASS: short-form Divine Skill, fight preview, ability block and review quota recovery, backup and reload');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
