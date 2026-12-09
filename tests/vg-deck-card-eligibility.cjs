const assert=require('node:assert/strict');
const rules=require('../ヴァンガード/VGデッキ作成/VG-Deck-rules.js');
const rideNames=['未来の魔法師 ゼーリス','見習い魔法師 ゼーリス','稀代の魔法師 ゼーリス','赫月の大魔法師 ゼーリス “幻創”'];
const cards=rideNames.map((name,i)=>({cardId:'ride'+i,name,grade:String(i),cardType:'ノーマルユニット',nation:['ケテルサンクチュアリ']}));
const byId=new Map(cards.map(c=>[c.cardId,c]));
const deck={nation:'ケテルサンクチュアリ',ride:Object.fromEntries(cards.map((c,i)=>[String(i),c.cardId])),main:{},g:{}};
for(const name of ['ユニット “幻影”','ユニット “○○・幻影”','幻影のユニット']) {
 const card={name,cardType:'ノーマルユニット',nation:['ダークステイツ']};
 assert.equal(rules.allowedInDeck(card,deck,byId),true);
 assert.equal(rules.allowedInDeck(card,{...deck,ride:{}},byId),false);
}
assert.equal(rules.allowedInDeck({name:'普通のユニット',effect:'幻影',cardType:'ノーマルユニット',nation:['ダークステイツ']},deck,byId),false);
assert.equal(rules.allowedInDeck({name:'幻影のオーダー',cardType:'セットオーダー',nation:['ダークステイツ']},deck,byId),false);
for(const cardType of ['トークン','トークンセットオーダー','マーカー','エネルギー']) {
 for(const zone of ['main','ride','g']) assert.equal(rules.availableInZone({cardType},zone,{crest:true}),false);
}
const crest={name:'エネルギージェネレーター',cardType:'ライドデッキクレスト',effect:'デッキには入れられない'};
assert.equal(rules.availableInZone(crest,'ride',{crest:true}),true);
assert.equal(rules.availableInZone(crest,'ride',{grade:'0'}),false);
assert.equal(rules.availableInZone(crest,'main'),false);
assert.equal(rules.availableInZone(crest,'g'),false);
for(const effect of ['これはデッキには入れられない','デッキに入れられない','デッキには入れることができない']) {
 const card={cardId:'outside',name:'デッキ外カード',cardType:'セットオーダー',effect,nation:['ケテルサンクチュアリ']};
 assert.equal(rules.availableInZone(card,'main'),false);
 const map=new Map([...byId,[card.cardId,card]]);
 assert.ok(rules.validate({...deck,main:{outside:1}},map,false).some(e=>e.includes('デッキに入れられません')));
}
assert.equal(rules.availableInZone({cardType:'セットオーダー',effect:'デッキに1枚だけ入れられる'},'main'),true);
console.log('PASS: 幻影の名前判定・ライドライン条件・デッキ外カード・クレスト専用枠');
for (const [name,cardType] of [['星域','その他'],['フォースⅠ','その他'],['アクセルⅡ','マーカー'],['プロテクトⅠ','イマジナリーギフト'],['今後追加するギフト','その他']]) {
 const card={cardId:'aid',name,cardType,nation:['ケテルサンクチュアリ']};
 assert.equal(rules.availableInZone(card,'main'),false,name);
 assert.ok(rules.validate({...deck,main:{aid:1}},new Map([...byId,['aid',card]]),false).some(e=>e.includes('メインデッキに入れられません')),name);
}
assert.equal(rules.availableInZone({cardType:'ノーマルユニット',name:'フォースを含むユニット',effect:'イマジナリーギフトを得る'},'main'),true);
for(const cardType of rules.config.mainCardTypes) assert.equal(rules.availableInZone({cardType},'main'),true);
console.log('PASS: astral plane, current/future gifts and other aids excluded; normal units/orders retained');

const specialCards = [
  { cardId: 'gripho', name: 'グリフォシィド', cardType: 'ノーマルユニット', grade: '0' },
  { cardId: 'zephiro', name: 'ゼフィロシィド', cardType: 'ノーマルユニット', grade: 0 },
  { cardId: 'calamity', name: '災厄カード', cardType: 'ノーマルオーダー', grade: '1', orderSubtype: '災厄' },
  { cardId: 'legacyCalamity', name: '旧形式のカード', cardType: 'ノーマルオーダー', grade: '2', race: ['災厄'] },
  { cardId: 'gospel', name: '福音カード', cardType: 'ノーマルオーダー', grade: '1', orderSubtype: '福音' },
  { cardId: 'ordinary', name: '通常のオーダー', cardType: 'ノーマルオーダー', grade: '1', effect: '「災厄」を選ぶ。' },
  { cardId: 'wrongGrade', name: 'グレード4のカード', cardType: 'ノーマルオーダー', grade: '4', orderSubtype: '災厄' },
  { cardId: 'nationOver', name: '国家の超トリガー', cardType: 'トリガーユニット', triggerType: 'オーバー', nation: ['ケテルサンクチュアリ'] },
  { cardId: 'neutralOver', name: '無国家の超トリガー', cardType: 'トリガーユニット', triggerType: 'オーバー' },
  { cardId: 'foreignOver', name: '別国家の超トリガー', cardType: 'トリガーユニット', triggerType: 'オーバー', nation: ['ダークステイツ'], searchNation: ['ケテルサンクチュアリ'] },
  { cardId: 'noNationOver', name: '国家未指定の超トリガー', cardType: 'トリガーユニット', triggerType: 'オーバー', nation: ['なし'] },
];
for (const card of specialCards) {
  card.nation ??= ['無国家'];
  byId.set(card.cardId, card);
}
const specialLine = starter => ({ ...deck, ride: { '0': starter } });
const slot = (targetDeck, key) => rules.slots(targetDeck, byId).find(s => s.key === key);
const eligible = (targetDeck, key, id) => rules.availableInZone(byId.get(id), 'ride', slot(targetDeck, key));
const gripho = specialLine('gripho');
const zephiro = specialLine('zephiro');
assert.equal(rules.slots(gripho, byId).length, 6);
assert.equal(rules.slots(zephiro, byId).length, 5);
assert.equal(slot(deck, 'overTrigger'), undefined);
assert.equal(eligible(deck, '1', 'calamity'), false);
assert.equal(eligible(deck, '1', 'ride1'), true);
assert.equal(eligible(gripho, '1', 'calamity'), true);
assert.equal(eligible(gripho, '2', 'legacyCalamity'), true);
assert.equal(eligible(gripho, '1', 'legacyCalamity'), false);
assert.equal(eligible(gripho, '1', 'gospel'), false);
assert.equal(eligible(gripho, '1', 'ordinary'), false);
assert.equal(eligible(gripho, '1', 'ride1'), false);
assert.equal(eligible(gripho, '3', 'wrongGrade'), false);
assert.equal(eligible(zephiro, '1', 'gospel'), true);
assert.equal(eligible(zephiro, '1', 'calamity'), false);
assert.equal(eligible(gripho, 'overTrigger', 'nationOver'), true);
assert.equal(eligible(gripho, 'overTrigger', 'neutralOver'), true);
assert.equal(eligible(gripho, 'overTrigger', 'noNationOver'), false);
assert.equal(eligible(gripho, 'overTrigger', 'foreignOver'), false);
assert.equal(eligible({ ...gripho, nation: '' }, 'overTrigger', 'foreignOver'), true);
assert.equal(eligible(zephiro, 'overTrigger', 'neutralOver'), false);
assert.equal(eligible(deck, '0', 'neutralOver'), false);
assert.deepEqual(['neutralOver', 'calamity', 'gripho', 'legacyCalamity'].map(id => byId.get(id))
  .sort(rules.compareRideCards).map(card => card.cardId), ['legacyCalamity', 'calamity', 'gripho', 'neutralOver']);
const withOver = { ...gripho, ride: { ...gripho.ride, '1': 'calamity', overTrigger: 'neutralOver' } };
assert.deepEqual(rules.validate(withOver, byId, false), []);
assert.deepEqual(rules.triggerCounts(withOver, byId), { オーバー: 1 });
assert.ok(rules.validate({ ...withOver, main: { nationOver: 1 } }, byId, false).some(error => error.includes('オーバートリガーは1枚まで')));
assert.ok(rules.validate({ ...withOver, ride: { ...withOver.ride, overTrigger: 'foreignOver' } }, byId, false, false, false, () => true)
  .some(error => error.includes('追加枠')));
console.log('PASS: グレード0ごとのオーダー、追加オーバートリガー枠、国家、ライドとメインを合わせた上限');

const battle = require('../ヴァンガード/VGミッションファイト/mission-battle.js');
const side = {
  field: {vanguard:'gripho'}, hand:[{cardId:'ride1',count:1}],
  remainingRide:['neutralOver','calamity','legacyCalamity'].map(cardId => ({cardId,count:1}))
};
const fight = battle.start({player:side, opponent:side}, byId);
assert.deepEqual(fight.state.player.rideDeck, ['calamity','legacyCalamity','neutralOver']);
assert.deepEqual(fight.state.opponent.rideDeck, ['calamity','legacyCalamity','neutralOver']);
fight.state.phase = 'ride';
assert.equal(fight.canRide('neutralOver', true), false);
console.log('PASS: ファイトでは両者の追加オーバートリガーをライドデッキの一番下に置く');
