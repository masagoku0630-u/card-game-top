const assert=require('node:assert/strict');const fs=require('fs');const terms=require('../ヴァンガード/VGミッションファイト/ability-terms.js');const rows=terms.validate(JSON.parse(fs.readFileSync('ヴァンガード/VGミッションファイト/ability-terms.json','utf8')));
(async()=>{
for(const text of ['カウンターブラスト①','カウンターブラスト１','カウンターブラスト(1)','カウンターブラスト【1】','【カウンターブラスト】(1)'])assert.equal(terms.parse(text,rows)[0].amount,1);
assert.ok(terms.parse('ソウルブラストX',rows)[0].error);
assert.equal(terms.parse('ソウルブラスト⑩',rows)[0].amount,10);
const custom={name:'新規用語',aliases:['別名'],number:'suffix',amount:1,steps:[{op:'move',source:'soul',destination:'drop',face:'any',selection:'choose'}]};terms.validate([...rows,custom]);assert.equal(terms.parse('別名②',[custom])[0].amount,2);
const who={deck:['a','b'],soul:['c','d'],hand:[],drop:[],bind:[],damage:['e','f'],damageDown:new Set([1])};
await terms.execute(who,terms.parse('カウンターブラスト①',rows)[0],async opts=>[opts[0].index]);assert.deepEqual([...who.damageDown],[1,0]);
await terms.execute(who,terms.parse('カウンターチャージ①',rows)[0],async()=>[1]);assert.deepEqual([...who.damageDown],[0]);
await terms.execute(who,terms.parse('別名②',[custom])[0],async()=>[0,1]);assert.deepEqual(who.drop,['c','d']);
const before=structuredClone(who);await assert.rejects(terms.execute(who,terms.parse('ソウルチャージ③',rows)[0],async()=>[]));assert.deepEqual(who,before);
assert.equal(await terms.execute(who,terms.parse('カウンターチャージ①',rows)[0],async()=>null),false);assert.deepEqual(who,before);
const multi={...custom,steps:[{op:'move',source:'deck',destination:'soul',face:'any',selection:'top'},{op:'move',source:'hand',destination:'drop',face:'any',selection:'choose'}]};await assert.rejects(terms.execute(who,{term:multi,amount:1},async()=>[]));assert.deepEqual(who,before);
console.log('PASS: numeric forms, custom terms, flip, move, insufficient cards, cancel, atomic multi-step rollback');
})().catch(e=>{console.error(e);process.exitCode=1});
