const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Battle = require('../../VG/VGミッションファイト/mission-battle.js');
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../../VG/VGカードリスト/cards_data.json'), 'utf8'));
const cards = new Map(catalog.map(card => [card.cardId, card]));
const ward = 'D-BT01/052';
const heal = 'DZ-BT13/141', draw = 'DZ-BT13/142', boost = 'DZ-BT13/143';
const apprentice = catalog.find(card => card.name === '見習い魔法師 ベルクレア');
const previous = catalog.find(card => card.name === '未来の魔法師 ベルクレア');
const unit = {cardType:'ノーマルユニット',grade:2,power:10000};
cards.set('leader', {...unit,name:'試験の魔法師',grade:3,
  effect:'【起】【V】:あなたの手札から魔法カードを1枚選び、オーダーゾーンに置く。'});
cards.set('normal', {...unit,name:'通常ユニット',effect:'【自】:このユニットが(R)に登場した時、1枚引く。'});

const rules = (game, event = 'main', ctx) => game.skills.available(event, ctx);
const first = async (_title, options) => options[0];
function start(data, orderLimit = 'shared') {
  const game = Battle.start({
    orderLimit, player: {field:{vanguard:'leader'},remainingMain:[{cardId:'normal',count:7}],...data},
    opponent: {field:{vanguard:'leader'}}
  }, cards);
  game.state.turnNumber = 1;
  game.state.phase = 'main';
  return game;
}
function nextTurn(game) {
  game.state.turnNumber++;
  game.standForTurn('player');
}

async function test() {
  for (const mode of ['shared','separate']) {
    const game = start({hand:[{cardId:boost,count:1},{cardId:draw,count:1},{cardId:heal,count:1}]}, mode);
    const player = game.state.player;
    assert.ok(await game.skills.run(rules(game).find(rule=>rule.id==='leader'),first));
    assert.deepEqual(player.order.map(order=>order.cardId),[boost]);
    assert.ok(game.setOrder(0));
    assert.equal(game.canSetOrder(0),false);
    assert.ok(await game.skills.run(rules(game).find(rule=>rule.id==='leader'),first));
    assert.deepEqual(player.order.map(order=>order.cardId),[boost,draw,heal]);
    assert.ok(await game.skills.run(rules(game).find(rule=>rule.id===boost),first));
    assert.equal(player.order[0].rested,true);
    assert.equal(game.power(player,'vanguard'),15000);
    assert.equal(rules(game).some(rule=>rule.orderIndex!=null),false);

    nextTurn(game);
    const firstDraw = rules(game).find(rule=>rule.id===draw && rule.program.steps.some(step=>step.op==='loseOrderSkill'));
    assert.ok(firstDraw);
    assert.ok(await game.skills.run(firstDraw,first));
    assert.equal(player.hand.length,1);
    nextTurn(game);
    const laterDraws = rules(game).filter(rule=>rule.id===draw);
    assert.equal(laterDraws.length,1);
    assert.doesNotMatch(laterDraws[0].text,/能力を失う/);
    assert.ok(await game.skills.run(laterDraws[0],first));
    assert.equal(player.hand.length,1);
    assert.equal(player.drop.length,1);

    nextTurn(game);
    player.drop.push(ward);
    const healSkill = rules(game).find(rule=>rule.id===heal);
    assert.equal(await game.skills.run(healSkill,async()=>null),false);
    assert.equal(player.order[2].rested,false);
    assert.ok(await game.skills.run(healSkill,async(_title,options)=>{
      assert.ok(options.every(option=>option.id!==ward));
      return options[0];
    }));
    assert.equal(player.field.frontLeft,'normal');
    assert.deepEqual(game.state.skillEntries,[]);
  }

  const game = start({
    field:{vanguard:apprentice.cardId}, hand:[{cardId:boost,count:2},{cardId:draw,count:1},{cardId:heal,count:1}],
    soul:[{cardId:previous.cardId,count:1}]
  });
  const player = game.state.player;
  assert.equal(rules(game,'enter',{slot:'vanguard'}).length,0);
  const ride = rules(game,'enter',{slot:'vanguard',rideFrom:previous.cardId})[0];
  assert.ok(ride);
  assert.ok(await game.skills.run(ride,async(_title,options)=>{
    if (options[0].zone==='soul') return options[0];
    if (Object.hasOwn(options[0],'includeDeck')) return options.find(option=>!option.includeDeck);
    return options.find(option=>option.id===boost) || null;
  }));
  assert.deepEqual(player.order.map(order=>order.cardId),[boost]);
  assert.equal(player.hand.at(-1),'normal');
  assert.equal(player.soul.length,0);
  assert.ok(game.canSetOrder(0));
  console.log('PASS: played vs effect placement, both limits, magic abilities, rest restrictions, and ride placement');
}

test().catch(error=>{
  console.error(error);
  process.exitCode=1;
});
