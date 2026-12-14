const assert=require('node:assert/strict'),fs=require('fs');
const r=require('../../VG/VGデッキ作成/VG-Deck-rules.js');
const registered=[...fs.readFileSync(require('node:path').resolve(__dirname,'../../VG/登録・開発/register.html'),'utf8').matchAll(/class="clan-button"\s+data-value="([^"]+)"/g)].map(m=>m[1]).filter(c=>c!=='なし');
assert.deepEqual(r.clans,registered);
const d={nation:'ケテルサンクチュアリ',ride:{},main:{},g:{}};
assert.equal(r.regulation(d),'Dスタンダード');assert.equal(r.slots(d,new Map()).length,5);
for(const regulation of ['Vスタンダード','Pスタンダード']){
 const deck={...d,regulation,clan:'ロイヤルパラディン'};
 assert.equal(r.slots(deck,new Map()).length,0);
 assert.equal(r.completionWarnings(deck).some(w=>w.includes('ライド')),false);
 assert.equal(r.allowedInDeck({cardId:'V-BT01/001',clan:'ロイヤルパラディン',vStandard:true},deck,new Map()),true);
 assert.equal(r.allowedInDeck({cardId:'V-BT01/002',clan:'かげろう'},deck,new Map()),false);
}
assert.equal(r.allowedInDeck({cardId:'DZ-BT01/001',clan:'なし',nation:['ケテルサンクチュアリ']},{...d,regulation:'Pスタンダード',clan:'ロイヤルパラディン'},new Map()),false);
assert.equal(r.allowedInDeck({cardId:'DZ-BT01/001',clan:'なし',nation:['ケテルサンクチュアリ']},{...d,regulation:'Vスタンダード',clan:'ロイヤルパラディン'},new Map()),false);
assert.equal(r.validate({...d,regulation:'Vスタンダード',clan:'ロイヤルパラディン'},new Map(),false).length,0);
console.log('PASS: 3 regulations, registration clan parity, old deck compatibility, clan/nation eligibility, ride warnings');
const vDeck={...d,regulation:'Vスタンダード',clan:'ロイヤルパラディン'};
assert.equal(r.allowedInDeck({cardId:'MIXED/001',clan:vDeck.clan,vStandard:true},vDeck,new Map()),true);
for(const vStandard of [false,undefined,'true',1]) assert.equal(r.allowedInDeck({cardId:'V-BT01/001',clan:vDeck.clan,vStandard},vDeck,new Map()),false);
assert.equal(r.allowedInDeck({cardId:'MIXED/002',clan:'かげろう',vStandard:true},vDeck,new Map()),false);
assert.equal(r.allowedInDeck({cardId:'MIXED/003',clan:vDeck.clan},{...vDeck,regulation:'Pスタンダード'},new Map()),true);
console.log('PASS: per-card V flag, mixed products, missing flag excluded, matching clan required');
