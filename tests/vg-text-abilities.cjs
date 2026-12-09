const assert=require('node:assert/strict'),fs=require('fs');
const Compiler=require('../ヴァンガード/VGミッションファイト/mission-text-compiler.js');
const Battle=require('../ヴァンガード/VGミッションファイト/mission-battle.js');
const registered=require('./read-card-catalog.cjs')('ヴァンガード/VGカードリスト/cards_data.json');
const find=n=>registered.find(c=>c.name.includes(n));
const c=(name,grade=1,effect='')=>({name,grade,cardType:'ノーマルユニット',power:8000,shield:5000,effect});
const cards=new Map([['mag',{...find('マグノリア'),name:'別名テストA'}],['odi',{...find('オディウム'),name:'別名テストB'}],['rez',{...find('奇跡の運命者 レザエル'),name:'別名テストC'}],['gauge',c('因果歪曲・断罪')],['one',c('グレード1')],['two',c('グレード2',2)],['three',c('グレード3',3)],['four',c('グレード4',4)],['order',{...c('オーダー'),cardType:'ノーマルオーダー'}]]);
const zone=(cardId,count)=>[{cardId,count}];
const side={field:{vanguard:'mag',frontLeft:'two',backLeft:'one',backRight:'two'},soul:zone('one',2),damage:zone('one',3),hand:zone('one',4),drop:[...zone('one',2),...zone('two',2),...zone('order',1)],remainingMain:zone('one',30)};
function start(v='mag',enabled=true){const game=Battle.start({abilities:enabled,player:{...side,field:{...side.field,vanguard:v}},opponent:{...side,field:{vanguard:'three'}}},cards);game.state.phase='main';game.state.turnNumber=1;return game;}
const choose=async(title,opts)=>opts[0];
(async()=>{
 assert.equal(Compiler.compile(cards.get('mag').effect)[0].ok,true);
 assert.ok(Compiler.compile(cards.get('odi').effect).every(p=>p.ok));
 assert.equal(Compiler.compileLine('【起】【(R)】:山札から1枚引く。解釈不能な効果。').ok,false);
 let g=start(),main=g.skills.available('main')[0];assert.equal(main.kind,'program');
 assert.equal(await g.skills.run(main,async(t,o)=>o.find(x=>x.slot==='backLeft')||o.find(x=>x.slot==='backRight')||o[0]),true);
 assert.ok(g.attackers().includes('backLeft'));assert.equal(g.power(g.state.player,'backLeft'),18000);assert.equal(g.skills.grade(g.state.player,'vanguard'),4);assert.equal(g.skills.drive(g.state.player,'vanguard'),3);
 assert.equal(g.skills.available('main').length,0);assert.equal(g.skills.endTurn('player'),'opponent');assert.equal(g.attackers().includes('backLeft'),false);assert.equal(g.power(g.state.player,'backLeft'),8000);assert.equal(g.skills.grade(g.state.player,'vanguard'),4);g.skills.endTurn('opponent');assert.equal(g.skills.grade(g.state.player,'vanguard'),3);
 // 追加コストを断っても、先に得た後列アタックは残る。
 g=start();await g.skills.run(g.skills.available('main')[0],async(t,o)=>o.find(x=>x.action===false)||o.find(x=>x.slot==='backLeft')||o[0]);assert.ok(g.attackers().includes('backLeft'));assert.equal(g.state.player.damageDown.size,0);assert.equal(g.power(g.state.player,'backLeft'),8000);
 // 後列から実際に攻撃し、ブーストを誤って付けない。NPCも同じ経路。
 g.state.phase='battle';let result=await g.attack('backLeft',true,'vanguard',[],undefined);assert.ok(result);assert.equal(result.support,null);assert.ok(g.state.player.rested.has('backLeft'));
 g=start();g.state.turn='opponent';g.state.opponent.field={vanguard:'mag',backLeft:'one'};await g.skills.run(g.skills.available('main')[0],async(t,o)=>o.find(x=>x.slot==='backLeft')||o.find(x=>x.action===false)||o[0]);assert.ok(g.attackers(g.state.opponent).includes('backLeft'));g.state.phase='battle';assert.ok(await g.enemyAttack('backLeft',[]));
 // レザエルの文章が改名しても動く。異なるグレード・合計ダメージ以下・ユニットのみ。
 g=start('rez');g.state.phase='battle';assert.equal(g.skills.available('attack',{slot:'vanguard',targetSlot:'frontLeft'}).length,0);
 const r=g.skills.available('attack',{slot:'vanguard',targetSlot:'vanguard'})[0];let selections=[];
 await g.skills.run(r,async(t,o)=>{if(t.startsWith('コールするユニット')){assert.ok(o.every(x=>cards.get(x.id).cardType.includes('ユニット')));selections.push(o.map(x=>x.id));return o[0];}return o.find(x=>x.slot==='backCenter')||o[0];});
 assert.equal(selections.length,2);assert.ok(!selections[1].includes('one'));assert.equal(g.state.skillEntries.length,2);assert.equal(g.state.player.damageDown.size,1);
 // 汎用のグレード上限コール／途中キャンセルでコスト含めロールバック。
 cards.set('custom',c('任意カード',3,'【起】【(V)】:【コスト】[【ソウルブラスト】(1)]することで、あなたのドロップからグレード2以下のユニットを1枚まで選び、コールする。'));
 g=start('custom');g.state.player.drop.push('four');let before=structuredClone(g.state.player);assert.equal(await g.skills.run(g.skills.available('main')[0],async(t,o)=>{if(t==='コールするサークル')return null;if(t.startsWith('コールするユニット'))assert.ok(!o.some(x=>x.id==='four'));return o[0];}),false);assert.deepEqual(g.state.player,before);
 // オディウム：ゲージ獲得、トリプルドライブ、ゲージの永続強化。
 g=start('odi');g.state.player.gauge=['gauge','gauge','gauge','gauge'];g.state.phase='battle';assert.equal(g.power(g.state.player,'frontLeft'),28000);g.state.turn='opponent';assert.equal(g.power(g.state.player,'frontLeft'),8000);g.state.turn='player';assert.equal(g.skills.available('battleEnd',{slot:'vanguard'}).length,0);
 await g.skills.run(g.skills.available('attack',{slot:'vanguard',targetSlot:'vanguard'})[0],async(t,o)=>o.find(x=>x.zone==='hand')||o[0]);assert.equal(g.state.player.gauge.length,5);assert.equal(g.skills.drive(g.state.player,'vanguard'),3);
 const divine=g.skills.available('battleEnd',{slot:'vanguard'})[0];before=structuredClone(g.state.player);let n=0;assert.equal(await g.skills.run(divine,async(t,o)=>++n===2?null:o[0]),false);assert.deepEqual(g.state.player,before);assert.equal(g.state.extraTurns,undefined);
 assert.equal(await g.skills.run(divine,choose),true);assert.equal(g.state.player.divineUsed,true);assert.equal(g.state.extraTurns.length,1);assert.equal(g.skills.endTurn('player'),'player');assert.deepEqual(g.state.activeExtra.skip,['ride','main']);assert.equal(g.skills.drive(g.state.player,'vanguard'),1);assert.equal(g.skills.endTurn('player'),'opponent');assert.equal(g.state.activeExtra,null);assert.equal(g.skills.drive(g.state.player,'vanguard'),2);
 assert.equal(start('mag',false).skills.available('main').length,0);
 console.log('PASS: real text with renamed cards; conditions, optional costs, atomic rollback, calls, rear attack (player/NPC), expiry, gauge/aura, triple drive, extra turn/skip, divine limit, abilities OFF, unsupported clause rejection');
})().catch(e=>{console.error(e);process.exitCode=1});
