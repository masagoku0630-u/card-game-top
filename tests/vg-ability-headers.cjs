const assert = require('node:assert/strict');
const directory = '../../VG/VGミッションファイト/';
const Compiler = require(directory + 'mission-text-compiler.js');
const Battle = require(directory + 'mission-battle.js');

const activate = '【起】前列の【R】【ターン１回】:山札から1枚引く。';
const attack = '【自】【後列の(R)】【ターン1回】:このユニットがヴァンガードにアタックした時、相手のヴァンガードがグレード3以上なら、1枚引く。';
const entrance = '【自】:このユニットが(R)に登場した時、【ソウルチャージ】(1)。';
const continuous = '【永】【V/後列の(R)】:自分のターン中、このユニットのパワー+5000。';
const guard = '【永】【G】:相手のターン中、このユニットのシールド+5000。';
const call = '【起】【V】:あなたのドロップからグレード2以下のユニットを1枚選び、中央後列の(R)にコールする。';
const riddenDraw = '【自】:このユニットがライドされた時、あなたが後攻なら、1枚引く。';
const unit = (effect = '', grade = 2) => ({name: 'ユニット', cardType: 'ノーマルユニット', effect, grade, power: 10000, shield: 5000});

function testKoufu() {
  const original = '【永】【(R)/(G)】:あなたのヴァンガードが「ヴァルガ」を含むグレード3以上なら、このユニットのパワー+5000/シールド+5000。(相手ターンも有効)';
  const summary = 'リアガードサークルかガーディアンサークルにこのカードがある時ヴァンガードがヴァルガを含むグレード3以上ならこのユニットのパワー+5000/シールド+5000。相手ターンも有効';
  const rule = Compiler.compileLine(original);
  assert.equal(rule.ok,true);
  assert.equal(Compiler.compareSummary(summary,original),true);
  assert.equal(Compiler.compareSummary(summary.replace('シールド+5000','シールド+10000'),original),false);
  const cards = new Map([
    ['koufu',{...unit(original,1),name:'猛炎の武僧 コウフウ',power:8000}],
    ['varga',{...unit('',3),name:'無双の運命者 ヴァルガ・ドラグレス'}],
    ['lowerVarga',{...unit('',2),name:'ヴァルガ'}],
    ['other',unit('',3)]
  ]);
  const side = vanguard => ({field:{vanguard,frontLeft:'koufu'},hand:[{cardId:'koufu',count:1}]});
  const game = Battle.start({player:side('varga'),opponent:side('other')},cards);
  const {state} = game;
  for (const turn of ['player','opponent']) {
    state.turn = turn;
    for (const [owner,expectedPower,expectedShield] of [[state.player,13000,10000],[state.opponent,8000,5000]]) {
      assert.equal(game.power(owner,'frontLeft'),expectedPower);
      assert.equal(game.guardOptions(owner)[0].shield,expectedShield);
    }
  }
  state.player.field.vanguard = 'lowerVarga';
  assert.equal(game.power(state.player,'frontLeft'),8000);
  assert.equal(game.shield('koufu',state.player),5000);
  state.player.field.vanguard = 'other';
  assert.equal(game.power(state.player,'frontLeft'),8000);
  assert.equal(game.shield('koufu',state.player),5000);
  state.opponent.field.vanguard = 'varga';
  assert.equal(game.power(state.opponent,'frontLeft'),13000);
  assert.equal(game.shield('koufu',state.opponent),10000);
}

async function testVarga() {
  const original = '【自】【(V)】【ターン1回】：このユニットがヴァンガードにアタックした時、【コスト】[【カウンターブラスト】(1)]することで、あなたと相手の、前列のリアガードすべてを退却させ、そのターン中、このユニットのパワー＋10000。そのバトル終了時、このユニットを【スタンド】させ、そのターン中、ドライブ－２。';
  const divine = '【ディヴァインスキル】-【自】【(V)】:このユニットがグレード3以上にアタックしたバトル終了時、相手のダメージゾーンが4枚以上で、このターンにこのユニットが2回以上アタックしているなら、【コスト】[【カウンターブラスト】(1)]することで、このユニットを【スタンド】させ、そのターン中、ドライブ+2。(ディヴァインスキルはあなたの他のカードも含めてファイト中合計1回だけ使える)';
  const summary = 'アタック時にCB1でお互いの前列を全部退却してパワー＋10000、そのバトルの終了時にスタンドしてドライブ－2ね。';
  const divineSummary = 'グレード3以上にアタックしたバトル終了時、相手4ダメ以上でこのターン2回目以降ならCB1でスタンドしてそのターン中ドライブ＋2';
  assert.equal(Compiler.compareSummary(summary,original),true);
  assert.equal(Compiler.compareSummary(summary.replace('CB1','CB2'),original),false);
  assert.equal(Compiler.compareSummary(summary,attack),false);
  assert.equal(Compiler.compareSummary(divineSummary,divine),true);
  assert.equal(Compiler.compareSummary(divineSummary.replace('4ダメ','5ダメ'),divine),false);
  assert.equal(Compiler.compareSummary(divineSummary,original),false);
  const compiled = Compiler.compileLine(original);
  assert.equal(compiled.targetV,true);
  assert.equal(compiled.once,true);
  assert.deepEqual(Compiler.compileLine(divine).condition,{kind:'gradedAttackEnd',grade:3,damage:4,attacks:2});
  const cards = new Map([
    ['varga',{...unit(original+'\n'+divine,3),name:'無双の運命者 ヴァルガ・ドラグレス',power:13000}],
    ['unit',unit()], ['grade3',unit('',3)],
    ['anotherDivine',unit('【ディヴァインスキル】-【起】【(V)】:1枚引く。',3)]
  ]);
  const side = (vanguard,damage) => ({
    field:{vanguard,frontLeft:'unit',frontRight:'unit',backCenter:'unit'},
    damage:[{cardId:'unit',count:damage}], remainingMain:[{cardId:'unit',count:10}]
  });
  const setup = (target='grade3',enemyDamage=2) => {
    const game = Battle.start({player:side('varga',3),opponent:side(target,enemyDamage)},cards);
    game.state.turnNumber = 2;
    game.state.phase = 'battle';
    return game;
  };
  for (const target of ['frontLeft','vanguard']) {
    const {state, skills, attack: fight} = setup();
    await fight('vanguard',false,target,[],undefined,{async skill(event,ctx) {
      const candidates = skills.available(event,ctx);
      if (event === 'attack' && target === 'vanguard') {
        assert.equal(candidates.length,1);
        assert.equal(candidates[0].optional,true);
      } else assert.deepEqual(candidates,[]);
    }});
    assert.equal(state.player.damageDown.size,0);
    assert.equal(state.player.rested.has('vanguard'),true);
    assert.equal(skills.drive(state.player,'vanguard'),2);
  }
  const game = setup();
  const {state:{player,opponent},skills} = game;
  let paymentCount = 0;
  let firstContext;
  const first = await game.attack('vanguard',true,'vanguard',[],undefined,{async skill(event,ctx) {
    firstContext = ctx;
    const [rule,...otherRules] = skills.available(event,ctx);
    assert.deepEqual(otherRules,[]);
    assert.ok(rule);
    assert.equal(player.rested.has('vanguard'),true);
    assert.equal(skills.drive(player,'vanguard'),2);
    if (event === 'attack') {
      assert.equal(rule.optional,true);
      assert.equal(await skills.run(rule,async()=>null),false);
      assert.deepEqual(ctx.battleEndEffects,[]);
      assert.ok(await skills.run(rule,async(_title,choices)=>{
        paymentCount++;
        return choices[0];
      }));
      assert.equal(game.power(player,'vanguard'),23000);
      assert.deepEqual(player.field,{vanguard:'varga',backCenter:'unit'});
      assert.deepEqual(opponent.field,{vanguard:'grade3',backCenter:'unit'});
      assert.equal(skills.drive(player,'vanguard'),2);
    } else {
      assert.equal(rule.optional,false);
      assert.equal(skills.available('battleEnd',{side:'player',slot:'vanguard',battleEndEffects:[]}).length,0);
      assert.ok(await skills.run(rule,async()=>{throw Error('バトル終了時にはコストを払わない');}));
      assert.equal(await skills.run(rule,async()=>null),false);
    }
  }});
  assert.equal(first.checks.filter(check=>check.label==='ドライブチェック').length,2);
  assert.equal(player.rested.has('vanguard'),false);
  assert.equal(skills.drive(player,'vanguard'),0);
  assert.deepEqual(firstContext.battleEndEffects,[]);
  assert.equal(opponent.damage.length,3);
  const second = await game.attack('vanguard',false,'vanguard',[],undefined,{async skill(event,ctx){
    const candidates = skills.available(event,ctx);
    if (event === 'attack') {
      assert.deepEqual(candidates,[]);
      return;
    }
    assert.equal(opponent.damage.length,4);
    const [choice] = candidates;
    assert.equal(candidates.length,1);
    assert.equal(choice.divine,true);
    assert.equal(choice.optional,true);
    assert.equal(await skills.run(choice,async()=>null),false);
    assert.equal(player.divineUsed,undefined);
    assert.ok(await skills.run(choice,async(_title,choices)=>{
      paymentCount++;
      return choices[0];
    }));
  }});
  assert.equal(second.checks.filter(check=>check.label==='ドライブチェック').length,0);
  assert.equal(paymentCount,2);
  assert.equal(player.damageDown.size,2);
  assert.equal(player.rested.has('vanguard'),false);
  assert.equal(skills.drive(player,'vanguard'),2);
  const third = await game.attack('vanguard',false,'vanguard',[],undefined,{skill(event,ctx){
    assert.deepEqual(skills.available(event,ctx),[]);
  }});
  assert.equal(third.checks.filter(check=>check.label==='ドライブチェック').length,2);
  assert.equal(player.rested.has('vanguard'),true);
  game.standForTurn('player');
  assert.deepEqual(player.attackCounts,{});
  game.state.phase = 'main';
  game.state.turnNumber += 2;
  player.field.vanguard = 'anotherDivine';
  assert.deepEqual(skills.available('main'),[]);

  for (const [grade,damage,priorAttacks] of [['unit',4,1],['grade3',3,1],['grade3',4,0]]) {
    const game = setup(grade,damage);
    game.state.player.attackCounts = {vanguard:priorAttacks,frontLeft:1};
    game.state.opponent.turnPower.vanguard = 50000;
    await game.attack('vanguard',false,'vanguard',[],undefined,{skill(event,ctx) {
      if (event === 'battleEnd') assert.deepEqual(game.skills.available(event,ctx),[]);
    }});
  }
  const rearTarget = setup('unit',4);
  rearTarget.state.player.attackCounts.vanguard = 1;
  rearTarget.state.opponent.field.frontLeft = 'grade3';
  let retiredBeforeBattleEnd = false;
  await rearTarget.attack('vanguard',false,'frontLeft',[],undefined,{
    retire(motion) {
      assert.equal(motion.id,'grade3');
      assert.equal(motion.to,'drop');
      assert.equal(rearTarget.state.opponent.field.frontLeft,undefined);
      retiredBeforeBattleEnd = true;
    },
    skill(event,ctx) {
      if (event !== 'battleEnd') return;
      assert.equal(retiredBeforeBattleEnd,true);
      assert.equal(rearTarget.skills.available(event,ctx)[0].divine,true);
    }
  });
}

async function test() {
  assert.match(Compiler.describeActivation(activate), /メインフェイズ.*任意.*前列のリアガードサークル.*ターン1回/);
  assert.match(Compiler.describeActivation(attack), /ヴァンガードにアタックした時.*使うか選べます.*後列のリアガードサークル/);
  assert.match(Compiler.describeActivation(guard), /相手のターン中.*ガーディアンサークル/);
  assert.equal(Compiler.compileLine('【起】【前列の(V)】:1枚引く。').ok, false);
  assert.equal(Compiler.compileLine('【起】【(R)/ソウル】:1枚引く。').ok, false);
  assert.equal(Compiler.compileLine('【自】【G】:このユニットが(G)に登場した時、1枚引く。').ok, false);

  const cards = new Map([
    ['timed', unit([activate, attack, entrance, continuous, guard].join('\n'))],
    ['caller', unit(call)], ['target', unit()], ['grade3', unit('', 3)]
  ]);
  const game = Battle.start({
    player: {
      field: {vanguard: 'timed', frontLeft: 'timed', frontRight: 'timed', backLeft: 'timed'},
      hand: [{cardId: 'timed', count: 1}], drop: [{cardId: 'target', count: 1}],
      remainingMain: [{cardId: 'target', count: 6}]
    },
    opponent: {field: {vanguard: 'target', frontRight: 'target'}}
  }, cards);
  const {state, skills} = game;
  const {player, opponent} = state;
  state.turnNumber = 1;
  state.phase = 'main';
  const slots = (event, ctx) => skills.available(event, ctx).map(rule => rule.slot);
  assert.deepEqual(slots('main'), ['frontLeft', 'frontRight']);
  assert.deepEqual(slots('enter', {slot: 'vanguard'}), []);
  assert.deepEqual(slots('enter', {slot: 'backLeft'}), ['backLeft']);
  assert.equal(game.power(player, 'vanguard'), 15000);
  assert.equal(game.power(player, 'frontLeft'), 10000);
  assert.equal(game.power(player, 'backLeft'), 15000);

  const used = skills.available('main')[0];
  assert.ok(await skills.run(used, async () => null));
  assert.deepEqual(slots('main'), ['frontRight']);
  assert.ok(game.moveRear('frontLeft'));
  assert.ok(game.moveRear('backLeft'));
  assert.deepEqual(slots('main'), ['frontRight']);

  const attackContext = {slot: 'backLeft', targetSlot: 'vanguard'};
  state.phase = 'battle';
  assert.deepEqual(slots('main'), []);
  assert.deepEqual(slots('attack', attackContext), []);
  opponent.field.vanguard = 'grade3';
  assert.deepEqual(slots('attack', {...attackContext, targetSlot: 'frontRight'}), []);
  assert.deepEqual(slots('attack', {...attackContext, slot: 'frontRight'}), []);
  const triggered = skills.available('attack', attackContext)[0];
  assert.ok(triggered);
  assert.equal(triggered.optional, false);
  assert.equal(skills.available('attack', attackContext)[0].text, triggered.text);
  assert.ok(await skills.run(triggered, async () => null));
  assert.deepEqual(slots('attack', attackContext), []);

  state.turn = 'opponent';
  state.turnNumber = 2;
  assert.equal(game.power(player, 'backLeft'), 10000);
  assert.equal(game.guardOptions(player).find(option => option.source === 'hand' && option.id === 'timed').shield, 10000);
  assert.equal(game.guardOptions(opponent).find(option => option.source === 'field').shield, 5000);
  state.turn = 'player';
  state.turnNumber = 3;
  state.phase = 'main';
  assert.equal(game.guardOptions(player).find(option => option.source === 'hand' && option.id === 'timed').shield, 5000);
  assert.deepEqual(slots('main'), ['frontRight', 'frontLeft']);
  player.field.vanguard = 'caller';
  assert.ok(await skills.run(skills.available('main', {slot: 'vanguard'})[0], async (_title, options) => {
    if (options[0].slot) assert.deepEqual(options.map(option => option.slot), ['backCenter']);
    return options[0];
  }));
  assert.equal(player.field.backCenter, 'target');

  assert.equal(Compiler.compileLine(riddenDraw.replace('なら、','なら')).event, 'ridden');
  assert.equal(Compiler.compileLine(riddenDraw.replace('1枚引く。','そのターン中、このユニットのパワー+5000。')).ok, false);
  const rideCards = new Map([
    ['starter', unit(riddenDraw, 0)], ['upgrade', unit(riddenDraw, 1)], ['deck-card', unit()]
  ]);
  const rideSide = {
    field: {vanguard: 'starter'}, hand: [{cardId: 'upgrade', count: 1}],
    remainingMain: [{cardId: 'deck-card', count: 3}]
  };
  const rideGame = Battle.start({player: rideSide, opponent: rideSide}, rideCards);
  const rideState = rideGame.state;
  const rideSkills = rideGame.skills;
  rideState.phase = 'ride';
  assert.deepEqual(rideSkills.available('ridden'), []);
  assert.ok(rideGame.ride(0, false));
  assert.deepEqual(rideSkills.available('ridden'), []);
  rideState.turn = 'opponent';
  assert.deepEqual(rideSkills.available('ridden'), []);
  assert.ok(rideGame.ride(0, false));
  const [starterSkill, ...others] = rideSkills.available('ridden');
  assert.deepEqual(others, []);
  assert.equal(starterSkill.id, 'starter');
  assert.equal(starterSkill.optional, false);
  assert.equal(rideState.opponent.field.vanguard, 'upgrade');
  assert.deepEqual(rideState.opponent.soul, ['starter']);
  assert.deepEqual(rideSkills.available('enter', {slot: 'vanguard'}), []);
  assert.ok(await rideSkills.run(starterSkill, async () => null));
  assert.deepEqual(rideState.opponent.hand, ['deck-card']);
  assert.equal(rideState.player.hand.length, 0);
  const optionalEffects = [
    '【自】【(V)】:あなたのターン終了時、【コスト】[手札から1枚捨てる]ことで、2枚引く。',
    '【自】【(V)】:あなたのターン終了時、あなたのユニットを1枚選び、そのターン中、パワー+5000。',
    '【自】【(V)】:あなたのターン終了時、1枚引き、相手のヴァンガードがグレード3以上なら、あなたのユニットを1枚選び、そのターン中、パワー+5000。'
  ];
  const optionalCards = new Map([
    ['optional',unit(optionalEffects.join('\n'),3)], ['grade2',unit()], ['grade3',unit('',3)]
  ]);
  const optionalGame = Battle.start({
    player:{field:{vanguard:'optional'}}, opponent:{field:{vanguard:'grade2'}}
  },optionalCards);
  const {state: optionalState, skills: optionalSkills} = optionalGame;
  const timing = () => optionalSkills.available('turnEnd').map(rule=>[rule.text,rule.optional]);
  assert.deepEqual(timing(),[[optionalEffects[1],true],[optionalEffects[2],false]]);
  optionalState.player.hand.push('grade2');
  optionalState.opponent.field.vanguard = 'grade3';
  assert.deepEqual(timing(),optionalEffects.map(effect=>[effect,true]));
  await testVarga();
  testKoufu();
  console.log('PASS: ability timing, Aldart draw, and Varga attack cost, front-row retire, and same-battle stand');
}

test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
