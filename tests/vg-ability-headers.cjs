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

function testDiagnostics() {
  const diagnose = text => Compiler.diagnose(Compiler.compileLine(text));
  const timing = diagnose('【自】【(R)】:このユニットが(G)に置かれた時、1枚引く。');
  assert.equal(timing.category,'発動タイミング');
  assert.equal(timing.fragment,'このユニットが(G)に置かれた時');
  const cost = diagnose('【起】【(V)】:【コスト】[手札から1枚バインドする]ことで、1枚引く。');
  assert.equal(cost.category,'コスト');
  assert.equal(cost.fragment,'【コスト】[手札から1枚バインドする]ことで、');
  const condition = diagnose('【永】【(R)】:あなたのソウルに「テスト」があるなら、このユニットのパワー+5000。');
  assert.equal(condition.category,'発動条件・適用条件');
  assert.equal(condition.fragment,'あなたのソウルに「テスト」があるなら');
  const action = diagnose('【起】【(R)】:相手のリアガードを1枚選び、新バインドする。');
  assert.equal(action.category,'処理内容');
  assert(action.terms.includes('新バインド'));
  assert.equal(diagnose('【起】【(R)】:1枚引く。未知の処理を行う。').fragment,'未知の処理を行う。');
  const mappedSource='【自】【(R)】:このユニットが攻撃した時、未知の処理を行う。';
  const mappedTiming={phrase:'このユニットが攻撃した時',canonical:'このユニットがアタックした時'};
  const mappedFailure=Compiler.compileReplacement('このユニットが攻撃した時、未知の処理を行う。',mappedSource,mappedTiming);
  assert.equal(Compiler.diagnose(mappedFailure).fragment,'未知の処理を行う。');
  assert.equal(Compiler.diagnose(mappedFailure).category,'処理内容');
  const input='【起】【(R)】:未知の条件なら勝つ。';
  const saved=Compiler.compile(input,new Map([[input,{notes:'【起】【(R)】:【コスト】[手札をバインドする]ことで、1枚引く。'}]]))[0];
  assert.equal(Compiler.diagnose(saved.attempts[0].result).category,'コスト');
  assert.equal(Compiler.diagnose(saved).fragment,'未知の条件なら');
  assert.match(Compiler.failureMessage(saved),/該当箇所「未知の条件なら」/);
}

async function testRideTarget() {
  const effect='【自】:このユニットが「ベルクレア」を含むグレード3にライドされた時、あなたの山札を上から7枚見て、2枚まで選び、捨て、山札をシャッフルする。';
  const program=Compiler.compileLine(effect);
  assert.equal(program.ok,true);
  assert.deepEqual(program.rideTo,{name:'ベルクレア',nameMode:'contains',grade:3,gradeMode:'exact'});
  assert.equal(Compiler.compileReplacement('【自】:このユニットがライドされた時、1枚引く。',effect).ok,false);
  const timing={phrase:Compiler.timingPhrase(effect),canonical:'このユニットがライドされた時'};
  assert.deepEqual(Compiler.compileSource(effect,timing).rideTo,program.rideTo);
  const exact=Compiler.compileLine('【自】:このユニットが「悠久の大魔法師 ベルクレア」にライドされた時、1枚引く。');
  assert.equal(exact.rideTo.nameMode,'exact');
  assert.equal(Compiler.matchesRideTarget(exact.rideTo,'別のベルクレア',3),false);
  assert.equal(Compiler.compileLine('【自】:このユニットがグレード3以上にライドされた時、1枚引く。').rideTo.gradeMode,'atLeast');
  const ids=Array.from({length:9},(_,index)=>'deck'+index);
  const cards=new Map([
    ['old',{...unit(effect,2),name:'稀代の魔法師 ベルクレア'}],['correct',{...unit('',3),name:'悠久の大魔法師 ベルクレア'}],
    ['wrongName',{...unit('',3),name:'別のヴァンガード'}],['wrongGrade',{...unit('',2),name:'ベルクレア'}],
    ...ids.map(id=>[id,unit()])
  ]);
  for(const [target,count] of [['correct',2],['correct',1],['correct',0],['wrongName',0],['wrongGrade',0]]) {
    const game=Battle.start({player:{field:{vanguard:'old'},hand:[{cardId:target,count:1}],
      remainingMain:ids.map((cardId,index)=>({cardId,count:1,positions:[index+1]}))},opponent:{field:{vanguard:'wrongName'}}},cards);
    game.state.phase='ride';
    assert.equal(game.ride(0,false),true);
    const rules=game.skills.available('ridden',{side:'player',slot:'vanguard'});
    assert.equal(rules.length,target==='correct'?1:0);
    if(!rules.length)continue;
    const selected=[];
    assert.equal(await game.skills.run(rules[0],async(_title,choices)=>{
      const offered=choices.filter(choice=>choice.id).map(choice=>choice.id);
      assert.deepEqual(offered,ids.slice(0,7).filter(id=>!selected.includes(id)));
      if(selected.length===count)return choices.find(choice=>choice.done);
      const next=choices.find(choice=>choice.id===offered.at(-1));selected.push(next.id);return next;
    }),true);
    assert.deepEqual(game.state.player.drop,selected);
    assert.deepEqual([...game.state.player.deck].sort(),ids.filter(id=>!selected.includes(id)).sort());
    assert.equal(game.state.skillMotions.at(-1).shuffle,true);
  }
}

async function testRiddenSelfCall() {
  const effect='【自】:このユニットが「躍進の騎士 アゼンシオル」にライドされた時、このカードを(R)にコールし、【ソウルチャージ】(1)。';
  const summary='このカードが躍進の騎士アゼンシオルにライドされたとき、このカードをソウルからリアガードサークルにコールする。';
  const program=Compiler.compileLine(effect);
  assert.equal(program.ok,true);
  assert.deepEqual(program.steps.map(step=>step.op),['callRiddenSelf','sc']);
  assert.equal(Compiler.compareSummary(summary,effect),true);
  assert.deepEqual(Compiler.compileReplacement(summary,effect).steps,program.steps);
  assert.equal(Compiler.compileReplacement(effect.replace('【ソウルチャージ】(1)','【ソウルチャージ】(2)'),effect).ok,false);
  assert.equal(Compiler.compileReplacement(effect.replace('このカードを(R)にコールし、【ソウルチャージ】(1)。','1枚引く。'),effect).ok,false);
  assert.equal(Compiler.compileLine('【起】【(R)】:このカードを(R)にコールする。').ok,false);
  assert.equal(Compiler.compileLine('【自】:このユニットが「レザエル」を含むグレード3にライドされた時、あなたのドロップからグレード2以下を1枚選び、(R)にコールする。').ok,true);
  const cards=new Map([
    ['old',{...unit(effect,1),name:'風巻の斥候 ベンテスタ'}],
    ['target',{...unit('',2),name:'躍進の騎士 アゼンシオル'}],
    ['wrong',{...unit('',2),name:'真勇の騎士 アゼンシオル'}],
    ['other',unit()],['deck1',unit()],['deck2',unit()]
  ]);
  for (const [target,cancel] of [['target',false],['target',true],['wrong',false]]) {
    const game=Battle.start({player:{field:{vanguard:'old',frontLeft:'other'},hand:[{cardId:target,count:1}],
      soul:[{cardId:'old',count:1}],remainingMain:[{cardId:'deck1',count:1,positions:[1]},{cardId:'deck2',count:1,positions:[2]}]},
      opponent:{field:{vanguard:'wrong'}}},cards);
    game.state.phase='ride';
    assert.equal(game.ride(0,false),true);
    const {player}=game.state;
    assert.deepEqual(player.soul,['old','old']);
    const rules=game.skills.available('ridden',{side:'player',slot:'vanguard'});
    assert.equal(rules.length,target==='target'?1:0);
    if(!rules.length)continue;
    assert.equal(await game.skills.run(rules[0],async(_title,options)=>cancel?null:options.find(option=>option.slot==='frontLeft')),!cancel);
    if(cancel){assert.deepEqual(player.soul,['old','old']);assert.equal(player.field.frontLeft,'other');continue;}
    assert.equal(player.field.vanguard,'target');
    assert.equal(player.field.frontLeft,'old');
    assert.deepEqual(player.soul,['old','deck1']);
    assert.deepEqual(player.drop,['other']);
    assert.equal(game.state.ridden.soulIndex,null);
    const motion=game.state.skillMotions.find(item=>item.from==='soul' && item.to==='frontLeft');
    assert.equal(motion.index,1);
    assert.equal(motion.summon,true);
    assert.equal(game.state.skillMotions.at(-1).to,'soul');
  }
}

async function testBoulderAxe() {
  const effect='【自】【(R)】:このユニットがヴァンガードにアタックした時、あなたのヴァンガードが「ヴァルガ」を含むグレード3以上なら、そのバトル中、このユニットのパワー+5000し、そのバトル終了時、このユニットを退却させ、1枚引く。(この効果は強制)';
  const program=Compiler.compileLine(effect);
  assert.equal(program.ok,true);
  assert.equal(program.forced,true);
  assert.deepEqual(program.steps,[{op:'stats',power:5000,duration:'battle'},{op:'atBattleEnd',steps:[{op:'retireSelf'},{op:'draw',count:1}]}]);
  const short=effect.replace('そのバトル中、このユニットのパワー+5000し、そのバトル終了時、このユニットを退却させ、1枚引く。','そのターン中、このユニットのパワー+5000。');
  assert.equal(Compiler.compileReplacement(short,effect).ok,false);
  const temporary=effect.replace('し、そのバトル終了時、このユニットを退却させ、1枚引く。','。');
  const cards=new Map([
    ['boulder',{...unit(effect,2),name:'ボルダーアクス・ドラゴン'}],
    ['temporary',unit(temporary,2)],['varga',{...unit('',3),name:'無双の運命者 ヴァルガ・ドラグレス',power:13000}],
    ['wrongV',unit('',3)],['lowV',{...unit('',2),name:'ヴァルガ'}],['target',{...unit('',3),power:13000}],['deck',unit()]
  ]);
  for(const [actor,vanguard,target,activates] of [['boulder','varga','vanguard',true],['boulder','varga','frontLeft',false],['boulder','wrongV','vanguard',false],['boulder','lowV','vanguard',false],['temporary','varga','vanguard',true]]) {
    const game=Battle.start({player:{field:{vanguard,frontLeft:actor},remainingMain:[{cardId:'deck',count:10}]},
      opponent:{field:{vanguard:'target',frontLeft:'target'},remainingMain:[{cardId:'deck',count:10}]}},cards);
    const {state,skills}=game,player=state.player;
    state.turnNumber=2;state.phase='battle';
    assert.equal(game.power(player,'frontLeft'),10000);
    await game.attack('frontLeft',false,target,[],undefined,{async skill(event,ctx){
      const rules=skills.available(event,ctx);
      if(event==='attack') {
        assert.equal(rules.length,activates?1:0);
        if(activates){assert.equal(rules[0].optional,false);assert.equal(await skills.run(rules[0],async()=>assert.fail('No choice needed')),true);assert.equal(game.power(player,'frontLeft'),15000);}
      } else if(event==='battleEnd') {
        assert.equal(rules.length,actor==='boulder'&&activates?1:0);
        if(rules.length){assert.equal(game.power(player,'frontLeft'),15000);assert.equal(await skills.run(rules[0],async()=>assert.fail('No choice needed')),true);}
      }
    }});
    if(actor==='boulder'&&activates){assert.equal(player.field.frontLeft,undefined);assert.deepEqual(player.drop,['boulder']);assert.deepEqual(player.hand,['deck']);}
    else {assert.equal(player.field.frontLeft,actor);assert.equal(game.power(player,'frontLeft'),10000);assert.deepEqual(player.hand,[]);}
    assert.equal((player.skillModifiers?.frontLeft||[]).some(modifier=>modifier.duration==='battle'),false);
  }
}

async function testRegisteredTiming() {
  const original='【自】【(R)】【ターン1回】:登場時、相手のヴァンガードがグレード3以上なら、1枚引く。';
  const second='【自】【(R)】:登場時、2枚引く。';
  const timing={phrase:'登場時',canonical:'このユニットが(R)に登場した時'};
  const registrations=new Map([[original,{text:original,notes:'',execution:'',timing}]]);
  assert.equal(Compiler.compileLine(original).reason,'発動タイミングが未対応');
  assert.equal(Compiler.compile(original,registrations)[0].once,true);
  assert.equal(Compiler.compile(second,registrations)[0].event,'enter');
  assert.equal(Compiler.compileReplacement('山札から1枚引く。',original,timing).ok,false);
  assert.equal(Compiler.compileReplacement('このユニットがアタックした時、1枚引く。',original,timing).ok,false);
  assert.equal(Compiler.compileReplacement('このユニットが登場した時、2枚引く。',second,timing).ok,true);
  const cards=new Map([['registered',unit(original)],['shared',unit(second)],['grade2',unit('',2)],['grade3',unit('',3)]]);
  const side={field:{vanguard:'grade2',frontLeft:'registered',frontRight:'shared'},remainingMain:[{cardId:'grade2',count:6}]};
  const game=Battle.start({player:side,opponent:{field:{vanguard:'grade2'}}},cards,[],registrations);
  game.state.turnNumber=2;game.state.phase='main';
  const enter=slot=>game.skills.available('enter',{side:'player',slot});
  assert.equal(enter('frontLeft').length,0);
  game.state.opponent.field.vanguard='grade3';
  assert.equal(game.skills.available('attack',{side:'player',slot:'frontLeft'}).length,0);
  assert.equal(await game.skills.run(enter('frontLeft')[0],async()=>null),true);
  assert.equal(enter('frontLeft').length,0);
  assert.equal(await game.skills.run(enter('frontRight')[0],async()=>null),true);
  assert.equal(game.state.player.hand.length,3);
}

async function testBoostEnd() {
  const effect='【自】【(R)】:このユニットがブーストしたバトル終了時、【コスト】[【ソウルブラスト】(1),このユニットを退却させる]ことで、1枚引く。';
  const summary='このユニットがブーストしたバトル終了時、ソウルブラスト1することと自身を退却させることで山札の上から1枚引く。';
  assert.equal(Compiler.compileLine(effect).event,'boostEnd');
  assert.equal(Compiler.compareSummary(summary,effect),true);
  assert.equal(Compiler.compareSummary(summary.replace('ソウルブラスト1','ソウルブラスト2'),effect),false);
  const cards=new Map([['angel',{...unit(effect,1),name:'ペインキラー・エンジェル',power:8000}],['rear',unit()],['vg',{...unit('',3),power:30000}]]);
  const side=soul=>({field:{vanguard:'vg',frontLeft:'rear',backLeft:'angel',backRight:'angel'},soul:soul?[{cardId:'rear',count:1}]:[],remainingMain:[{cardId:'rear',count:10}]});
  for(const [boost,soul,use,opponent] of [[true,true,true,false],[true,true,false,false],[false,true,true,false],[true,false,true,false],[true,true,true,true]]) {
    const game=Battle.start({player:side(soul),opponent:side(soul)},cards);
    const who=opponent?game.state.opponent:game.state.player;
    game.state.turn=opponent?'opponent':'player';game.state.phase='battle';
    let offered=0;
    const view={async skill(event,ctx){
      const rules=game.skills.available(event,ctx);
      if(event==='boostEnd'){
        offered+=rules.length;
        assert.equal(ctx.slot,'backLeft');
        assert.equal(who.rested.has('backLeft'),true);
        if(rules.length){assert.equal(rules[0].optional,true);assert.equal(rules[0].id,'angel');if(use)assert.equal(await game.skills.run(rules[0],async(_,choices)=>choices[0]),true);}
      }else assert.equal(rules.some(rule=>rule.id==='angel'),false);
    }};
    if(opponent)await game.enemyAttack('frontLeft',[],'vanguard',undefined,view,boost);
    else await game.attack('frontLeft',boost,'vanguard',[],undefined,view);
    const resolve=boost&&soul&&use;
    assert.equal(offered,boost&&soul?1:0);
    assert.equal(who.field.backLeft,resolve?undefined:'angel');
    assert.equal(who.field.backRight,'angel');
    assert.equal(who.soul.length,soul&&!resolve?1:0);
    assert.deepEqual(who.drop,resolve?['rear','angel']:[]);
    assert.equal(who.hand.length,resolve?1:0);
  }
}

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

function testGuardianEnemyGrade() {
  const effect='【永】【(G)】:相手のヴァンガードがグレード3以上なら、このユニットのシールド+5000。';
  const program=Compiler.compileLine(effect);
  assert.equal(program.ok,true);
  assert.deepEqual(program.condition,{kind:'enemyGrade',min:3});
  const cards=new Map([['guardian',{...unit(effect,0),cardType:'トリガーユニット',shield:15000}],['grade2',unit('',2)],['grade3',unit('',3)]]);
  const side=vanguard=>({field:{vanguard},hand:[{cardId:'guardian',count:1}]});
  const game=Battle.start({player:side('grade2'),opponent:side('grade3')},cards);
  const {player,opponent}=game.state;
  assert.equal(game.guardOptions(player)[0].shield,20000);
  assert.equal(game.guardOptions(opponent)[0].shield,15000);
  opponent.field.vanguard='grade2';
  assert.equal(game.guardOptions(player)[0].shield,15000);
  player.field.vanguard='grade3';
  assert.equal(game.guardOptions(opponent)[0].shield,20000);
  opponent.skillModifiers={vanguard:[{grade:1,owner:'opponent'}]};
  assert.equal(game.guardOptions(player)[0].shield,20000);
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
  testGuardianEnemyGrade();
  await testBoostEnd();
  await testRegisteredTiming();
  await testRideTarget();
  await testRiddenSelfCall();
  await testBoulderAxe();
  testDiagnostics();
  console.log('PASS: ability timing, Aldart draw, and Varga attack cost, front-row retire, and same-battle stand');
}

test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
