const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const folder = path.join(__dirname, '../ヴァンガード/VGミッションファイト');
function environment(storage = new Map()) {
  const context = vm.createContext({structuredClone, console,
    localStorage: {getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value)}});
  for (const name of ['../VGデッキ作成/VG-Deck-rules.js', 'mission-learning.js', 'mission-battle.js']) {
    vm.runInContext(fs.readFileSync(path.join(folder, name), 'utf8'), context);
  }
  return {learning: vm.runInContext('MissionLearning', context), battle: vm.runInContext('MissionBattle', context)};
}
(async () => {
  const storage = new Map();
  const {learning, battle} = environment(storage);
  const context = {target:'vanguard', damage:3, critical:1, drives:0,
    attack:20000, defense:10000, hand:4, remaining:1, abilities:true};
  const options = [{index:0, shield:15000, keep:0}, {index:1, shield:10000, keep:0.8}];
  assert.equal(learning.choose(context, options, () => 1).mode, 'minimum');
  for (let i=0;i<30;i++) {
    await learning.complete('take-'+i, [{context,mode:'take',blocked:false,spent:0}], true);
    await learning.complete('guard-'+i, [{context,mode:'minimum',blocked:false,spent:2}], false);
  }
  assert.equal(learning.choose(context, options, () => 1).mode, 'take', 'observed outcomes must change a decision');
  assert.notEqual(learning.choose({...context,damage:5}, options, () => 0).mode, 'take', 'do not explore a lethal no-guard');
  const exported = JSON.parse(JSON.stringify(learning.exportData()));
  exported.model = {untrusted:'must be rebuilt from records'};
  const imported = environment().learning;
  assert.equal(await imported.importData(exported),60);
  assert.equal(await imported.importData(exported),0);
  assert.equal(imported.choose(context,options,()=>1).mode,'take');
  assert.equal(environment(storage).learning.stats().matches,60);
  await assert.rejects(imported.importData({version:1,records:[{id:'bad',won:true,steps:[{}]}]}));
  assert.equal(imported.stats().matches,60);
  const otherTab=environment(storage).learning;
  await learning.complete('tab1',[{context,mode:'take',blocked:false,spent:0}],true);
  await otherTab.complete('tab2',[{context,mode:'take',blocked:false,spent:0}],true);
  assert.equal(environment(storage).learning.stats().matches,62);
  const cards=new Map([
    ['vg',{name:'vg',grade:1,power:10000,cardType:'ノーマルユニット'}],
    ['guard',{name:'guard',grade:0,power:5000,shield:15000,cardType:'トリガーユニット'}],
    ['draw',{name:'draw',grade:1,power:10000,cardType:'ノーマルユニット'}]
  ]);
  const side={field:{vanguard:'vg'},hand:[{cardId:'guard',count:2}],
    damage:[{cardId:'draw',count:5}],remainingMain:[{cardId:'draw',count:5}]};
  const game=battle.start({player:side,opponent:side},cards);
  game.state.phase='battle';
  await game.attack('vanguard',false);
  assert.equal(game.state.learningSteps.length,2);
  assert.equal(game.state.opponent.damage.length,5);
  assert.equal(game.state.opponent.hand.length,1);
  assert.equal(game.state.learningSteps[1].blocked,true);
  assert.equal(learning.stats().matches,61,'unfinished games must not be trained');
  game.state.turn='opponent';
  await game.enemyAttack('vanguard',[]);
  assert.equal(game.state.player.hand.length,3,'manual no-guard must stay manual');
  assert.equal(game.state.learningSteps.at(-1).actor,'player');
  assert.equal(game.state.learningSteps.at(-1).mode,'take');
  // Every supported decision category must learn, survive export and preserve legality.
  const kinds=['attack','call','ride','rideCost','order','move','ability','abilityCost','trigger','heal','feather'];
  const fresh=environment().learning;
  for(const kind of kinds){
    const choices=[{key:'a',value:'a',prior:0.6},{key:'b',value:'b',prior:0.1}];
    assert.equal(fresh.action(game.state,cards,kind,choices,()=>1),'a');
    const step=game.state.learningSteps.at(-1);
    for(let i=0;i<20;i++){
      await fresh.complete(kind+'-a-'+i,[step],false);
      await fresh.complete(kind+'-b-'+i,[{...step,action:'b'}],true);
    }
    assert.equal(fresh.action(game.state,cards,kind,choices,()=>1),'b',kind+' should use learned outcomes');
    assert.equal(fresh.action(game.state,cards,kind,[choices[0]],()=>1),'a','unavailable actions must never be selected');
  }
  const restored=environment().learning;
  await restored.importData(JSON.parse(JSON.stringify(fresh.exportData())));
  for(const kind of kinds) assert.equal(restored.action(game.state,cards,kind,[{key:'a',value:'a',prior:0.6},{key:'b',value:'b',prior:0.1}],()=>1),'b');
  const human=environment().learning;
  const options2=[{key:'a',value:'a',prior:0.6},{key:'b',value:'b',prior:0.1}];
  // Mirror the board to prove player observations feed the NPC's same situation.
  const mirror={...game.state,player:game.state.opponent,opponent:game.state.player,learningSteps:[]};
  human.observe(mirror,cards,'attack','b');
  const observed=mirror.learningSteps[0];
  for(let i=0;i<25;i++)await human.complete('human-win-'+i,[observed],false);
  assert.equal(human.action(game.state,cards,'attack',options2,()=>1),'b','player wins must improve NPC action scores');
  const portable=environment().learning;
  await portable.importData(JSON.parse(JSON.stringify(human.exportData())));
  assert.equal(portable.action(game.state,cards,'attack',options2,()=>1),'b');
  assert.equal(portable.exportData().records[0].steps[0].actor,'player');
  const tutorialEnv=environment();
  tutorialEnv.learning.choose=()=>({indices:[],mode:'take'});
  const tutorial=tutorialEnv.battle.start({learn:true,player:side,opponent:side},cards);
  tutorial.state.phase='battle';
  const firstAttack=await tutorial.attack('vanguard',false);
  assert.ok(firstAttack.guardians.length>0,'tutorial first attack must guard even when AI wants to take damage');
  assert.equal(tutorial.state.tutorialGuardDone,true);
  assert.equal(firstAttack.blocked,true);
  tutorial.state.player.rested.clear();
  const laterAttack=await tutorial.attack('vanguard',false);
  assert.equal(laterAttack.guardians.length,0,'later attacks return to normal AI choice');
  console.log('PASS: all 11 action categories learn and reload; legal candidates, guard learning, JSON migration/merge, NPC/manual guard');
})().catch(error => {console.error(error);process.exitCode=1;});
