const assert = require('node:assert/strict');
const folder = '../../VG/VGミッションファイト/';
const Blocks = require(folder + 'ability-blocks.js');
const Compiler = require(folder + 'mission-text-compiler.js');
const Battle = require(folder + 'mission-battle.js');

const dress = '【オーバードレス】-「トリクスタ」';
const draw = '【起】【(V)】:山札から1枚補充する。';
const similar = '【起】【(V)】:山札から2枚補充する。';
const continuous = '【永】【(V)】:このユニットの特殊な強化。';
const options = '【自】登場した時、以下を1つ行う。\n・【ソウルチャージ】(1)。\n・『【起】【(R)】:山札から1枚引く。』を得る。';
const execution = '【起】【(V)】:山札から1枚引く。';

async function test() {
  const annotated='【起】【(R)】【ターン1回】:1枚引く。山札から1枚補充する。';
  const clarification={fragment:'山札から1枚補充する。',explanation:'山札から1枚引く'};
  const [record]=Blocks.validate([{text:annotated,notes:'',execution:'',clarifications:[clarification]}]);
  const program=Compiler.compile(annotated,new Map([[annotated,record]]))[0];
  assert.equal(program.ok,true);
  assert.equal(program.once,true);
  assert.deepEqual(program.steps.map(step=>[step.op,step.count]),[['draw',1],['draw',1]]);
  const other=annotated+'未知の処理を行う。';
  const partial=Compiler.compileClarifications(other,'',null,[clarification]);
  assert.equal(partial.ok,false);
  assert.equal(Compiler.diagnose(partial).fragment,'未知の処理を行う。');
  assert.equal(Compiler.compileClarifications(annotated+clarification.fragment,'',null,[clarification]),null);
  assert.deepEqual(Blocks.split(dress + '\r\n' + draw + continuous + '\n' + options), [dress, draw, continuous, options]);
  assert.deepEqual(Blocks.split('【自】一つ目。\n【永】二つ目。'), ['【自】一つ目。', '【永】二つ目。']);
  const storage = new Map();
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => assert.fail('Ability blocks should not be written to localStorage')
  };
  globalThis.BrowserData = {
    async request(database, name, operation) {
      const request = operation({
        put: row => storage.set(row.text, row),
        getAll: () => ({result: [...storage.values()]})
      });
      return request.result;
    }
  };
  const entries = [
    {text: dress, notes: 'トリクスタに重ねる。', execution: ''},
    {text: draw, notes: 'メインフェイズに1枚引く。', execution},
    {text: continuous, notes: '自分のターン中にパワーを加える。', execution: '【永】【(V)】:あなたのターン中、このユニットのパワー+5000。'}
  ];
  await Blocks.update(entries);
  const registrations = Blocks.snapshot();
  const missing = '【起】【(V)】【ターン1回】:山札を補充する。';
  const oldNotes = new Map([[missing,{text:missing,notes:'山札から1枚引く',execution:''}]]);
  const [restored] = Compiler.compile(missing,oldNotes);
  assert.equal(restored.ok,true);
  assert.equal(restored.registered,true);
  assert.equal(restored.once,true);
  assert.deepEqual(restored.steps,[{op:'draw',count:1}]);
  const ownTurn = '【永】【(V)】:あなたのターン中、このユニットのパワー+5000。';
  assert.equal(Compiler.compileReplacement('このユニットのパワー+5000',ownTurn).ok,false);
  const conditional = '【起】【(V)】:相手のヴァンガードがグレード3以上なら、1枚引く。';
  assert.equal(Compiler.compileReplacement('山札から1枚引く',conditional).ok,false);
  assert.deepEqual(Blocks.similar(similar, registrations), [entries[1]]);
  assert.equal(Compiler.compile(similar, registrations)[0].ok, false);
  assert.equal(Compiler.compile(dress, registrations)[0].ok, false);
  assert.equal(Compiler.compile(draw, registrations)[0].text, draw);

  const cards = new Map([
    ['A', {name: 'カードA', effect: dress + '\n' + draw, grade: 2, power: 10000}],
    ['B', {name: 'カードB', effect: draw + '\n' + continuous, grade: 2, power: 10000}],
    ['C', {name: 'カードC', effect: similar, grade: 1, power: 8000}]
  ]);
  const side = cardId => ({field: {vanguard: cardId}, remainingMain: [{cardId: 'C', count: 3}]});
  const game = Battle.start({player: side('A'), opponent: side('B')}, cards, [], registrations);
  game.state.phase = 'main';
  for (const side of ['player', 'opponent']) {
    game.state.turn = side;
    const skills = game.skills.available('main');
    assert.equal(skills.length, 1);
    assert.equal(skills[0].text, draw);
    assert.equal(await game.skills.run(skills[0], async () => null), true);
    assert.equal(game.state[side].hand.length, 1);
  }
  assert.equal(game.power(game.state.opponent, 'vanguard'), 15000);
  game.state.turn = 'player';
  assert.equal(game.power(game.state.opponent, 'vanguard'), 10000);

  await Blocks.update([{text: draw, deleted: true}]);
  assert.equal(Compiler.compile(draw, Blocks.snapshot())[0].ok, false);
  assert.equal(Compiler.compile(draw, registrations)[0].ok, true);
  console.log('PASS: ability blocks, exact sharing, similar suggestion, both fighters, continuous effects, deletion');
}

test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
