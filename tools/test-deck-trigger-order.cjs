const assert = require('node:assert/strict');
const rules = require('../ヴァンガード/VGデッキ作成/VG-Deck-rules.js');
const cards = ['ヒール','ドロー','フロント','クリティカル','オーバー'].map((triggerType,i)=>({cardType:'トリガーユニット',triggerType,grade:triggerType==='ヒール'?3:0,cardId:String(i)}));
cards.push({cardType:'ノーマルユニット',grade:0,cardId:'normal'}, {cardType:'ノーマルオーダー',grade:3,cardId:'order'});
for (const byGrade of [false,true]) {
 const result=[...cards].sort((a,b)=>rules.compareDisplayCards(a,b,(a,b)=>a.cardId.localeCompare(b.cardId),byGrade));
 assert.deepEqual(result.map(c=>c.triggerType||c.cardId),['normal','オーバー','クリティカル','フロント','ドロー','ヒール','order']);
}
console.log('成功: 一覧・確認画面のトリガー順、グレード3ヒール、オーダーの末尾表示');
