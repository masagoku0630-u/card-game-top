const assert = require('node:assert/strict');
const Battle = require('../../VG/VGミッションファイト/mission-battle.js');

const orders = {
  magic: {orderSubtype: '魔法'},
  legacyMagic: {orderType: '魔法'},
  other: {orderSubtype: '楽装'},
  greatMagic: {orderSubtype: '極大魔法'},
  highGrade: {grade: 4, orderSubtype: '魔法'},
  blitz: {cardType: 'ブリッツオーダー'},
  normal: {cardType: 'ノーマルオーダー', effect: '【コスト】[【カウンターブラスト】(1)]することでプレイできる!\nあなたの山札から福音カードを1枚まで探し、公開して手札に加え、山札をシャッフルする。'},
  normal2: {cardType: 'ノーマルオーダー', effect: '1枚引く。'}
};
const cards = new Map(Object.entries(orders).map(([id, fields]) => [
  id, {name: id, grade: 1, cardType: 'セットオーダー', effect: '【起】【オーダーゾーン】【ターン1回】:1枚引く。', ...fields}
]));
cards.set('leader', {
  name: 'リーダー', cardType: 'ノーマルユニット', grade: 3, power: 13000,
  effect: '【永】【(V)】:このターンにあなたがオーダーをプレイしているなら、このユニットのパワー+5000。'
});
cards.set('gospel', {name:'福音', cardType:'ノーマルオーダー', orderSubtype:'福音', grade:1, effect:'1枚引く。'});

const side = {
  field: {vanguard: 'leader'},
  hand: Object.keys(orders).map(cardId => ({cardId, count: 1})),
  order: [{cardId: 'magic', count: 1}, {cardId: 'other', count: 1}],
  damage: [{cardId:'leader', count:1}],
  remainingMain: [{cardId: 'leader', count: 8}, {cardId:'gospel', count:1}]
};
function start(orderLimit) {
  const game = Battle.start({player: side, opponent: side, orderLimit}, cards);
  game.state.phase = 'main';
  game.state.turnNumber = 1;
  return game;
}
const handIndex = (game, id) => game.state[game.state.turn].hand.indexOf(id);
const play = (game, id) => game.setOrder(handIndex(game, id));
const canPlay = (game, id) => game.canSetOrder(handIndex(game, id));

for (const mode of [undefined, 'shared', 'separate']) {
  for (const first of ['magic', 'other']) {
    const game = start(mode);
    assert.ok(play(game, first));
    for (const id of Object.keys(orders)) assert.equal(canPlay(game, id), false);
    assert.equal(game.state.player.order.length, 3);
  }
}

async function checkIndependentLimits() {
  const game = start();
  assert.equal(game.power(game.state.player, 'vanguard'), 13000);
  assert.equal(canPlay(game, 'highGrade'), false);
  assert.equal(canPlay(game, 'blitz'), false);
  game.state.phase = 'ride';
  assert.equal(canPlay(game, 'magic'), false);
  game.state.phase = 'main';
  const orderSkills = () => game.skills.available('main').filter(rule => rule.orderIndex != null);
  const normalRule = id => game.skills.normalOrderRule(handIndex(game,id));
  assert.equal(orderSkills().length, 2);
  assert.ok(play(game, 'legacyMagic'));
  assert.equal(canPlay(game, 'other'), false);
  assert.equal(game.power(game.state.player, 'vanguard'), 18000);
  assert.ok(normalRule('normal'));
  assert.equal(await game.skills.run(normalRule('normal'), async () => null), false);
  assert.ok(normalRule('normal'));
  assert.ok(await game.skills.run(normalRule('normal'), async (_title, options) => options[0]));
  assert.ok(game.state.player.hand.includes('gospel'));
  assert.equal(normalRule('normal2'), null);
  assert.ok(game.state.player.drop.includes('normal'));
  const skill = orderSkills()[0];
  assert.ok(await game.skills.run(skill, async () => null));
  assert.equal(orderSkills().length, 2);
  assert.equal(await game.skills.run(skill, async () => null), false);
  assert.ok(await game.skills.run(orderSkills()[0], async () => null));
  assert.equal(orderSkills().length, 1);
  assert.equal(game.state.player.order.length, 3);
  for (const id of Object.keys(orders)) assert.equal(play(game, id), false);

  game.standForTurn('opponent');
  assert.equal(game.power(game.state.player, 'vanguard'), 13000);
  assert.ok(await game.skills.run(orderSkills()[0], async () => null));
  assert.equal(orderSkills().length, 1);
  assert.ok(await game.skills.run(normalRule('normal'), async (_title, options) => options[0]));
  assert.ok(play(game, 'magic'));
  assert.equal(play(game, 'other'), false);
  assert.equal(game.power(game.state.opponent, 'vanguard'), 18000);
  game.standForTurn('opponent');
  assert.ok(play(game, 'legacyMagic'));
  assert.equal(play(game, 'greatMagic'), false);
  assert.ok(await game.skills.run(orderSkills()[0], async () => null));
  game.standForTurn('player');
  assert.equal(game.power(game.state.player, 'vanguard'), 13000);
  assert.ok(orderSkills().length > 0);
  assert.ok(play(game, 'greatMagic'));
  assert.ok(normalRule('normal2'));
}

checkIndependentLimits().then(() => {
  console.log('PASS: separate set and normal order plays, card-specific activation limits and turn resets');
}).catch(error => { console.error(error); process.exitCode = 1; });
