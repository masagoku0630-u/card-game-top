const assert=require('node:assert/strict'),B=require('../ヴァンガード/VGミッションファイト/mission-battle.js');
const C=(name,grade,effect='',extra={})=>({name,grade,power:13000,shield:5000,cardType:'ノーマルユニット',effect,...extra});
const cards=new Map([
 ['rez',C('奇跡の運命者 レザエル',3,'【ディヴァインスキル】-【起】【(V)】:テスト',{personaRideIcon:true})],
 ['vita',C('奇跡の運命王 レザエル・ヴィータ',3,'【永】【(V)】:このユニットは「奇跡の運命者 レザエル」としても扱う。あなたのターン中、それらが持つ【ディヴァインスキル】すべてを得る。',{personaRideIcon:true})],
 ['varga',C('無双の運命者 ヴァルガ・ドラグレス',3)],['ras',C('無双の魔刃竜 ヴァルガ・ドラグレス “羅刹”',3)],
 ['a',C('テスト',1,'【起】【(R)】【ターン1回】:【コスト】[【カウンターブラスト】(1)]することで、そのターン中、このユニットのパワー+10000。')],
 ['b',C('テスト2',2)],['crit',C('クリティカル',0,'',{cardType:'トリガーユニット',triggerType:'クリティカル'})],
 ['auto',C('開始時',1,'【自】【(R)】:あなたのバトルフェイズ開始時、山札から1枚引く。')]
]);
const side={field:{vanguard:'rez',frontLeft:'a',backLeft:'auto'},hand:[{cardId:'vita',count:1}],soul:[{cardId:'rez',count:1}],damage:[{cardId:'a',count:3}],drop:[{cardId:'crit',count:2},{cardId:'a',count:1},{cardId:'b',count:1}],remainingMain:[{cardId:'a',count:20}]};
const make=(abilities=true)=>{const g=B.start({abilities,player:side,opponent:side},cards);g.state.turnNumber=1;return g;};
const pick=async(t,options,optional)=>optional?null:options[0];
(async()=>{
 let g=make();g.state.phase='ride';assert.equal(g.ride(0,false),true);assert.equal(g.state.lastPersona,true);assert.equal(g.state.player.field.vanguard,'vita');assert.equal(g.state.player.hand.length,0);g.state.phase='main';assert.equal(g.skills.granted(g.state.player,'vanguard').length,2);const div=g.skills.available('main').find(r=>r.divine);assert.ok(div);assert.equal(await g.skills.run(div,pick),true);assert.equal(g.state.player.divineUsed,true);assert.equal(g.state.player.driveDelta,1);assert.equal(g.state.player.drop.includes('crit'),false);assert.equal(g.skills.available('main').some(r=>r.divine),false);assert.equal(g.canRide('varga',false),false);
 g=make(false);g.state.phase='ride';g.ride(0,false);assert.equal(g.state.lastPersona,false);assert.equal(g.skills.available('main').length,0);
 g=make();g.state.phase='main';const act=g.skills.available('main').find(r=>r.kind==='program');const before=structuredClone(g.state.player);assert.equal(await g.skills.run(act,async()=>null),false);assert.deepEqual(g.state.player,before);assert.equal(await g.skills.run(act,pick),true);assert.equal(g.state.player.damageDown.size,1);assert.equal(g.power(g.state.player,'frontLeft'),23000);assert.equal(g.skills.available('main').some(r=>r.kind==='program'),false);g.state.turnNumber=2;assert.equal(g.skills.available('main').some(r=>r.kind==='program'),true);g.state.phase='battle';assert.equal(await g.skills.run(act,pick),false);const auto=g.skills.available('battleStart')[0];assert.ok(auto);assert.equal(await g.skills.run(auto,pick),true);
 g=make();g.state.player.field.vanguard='varga';g.state.player.hand=['ras'];g.state.phase='ride';assert.equal(g.ride(0,false),true);assert.equal(g.state.lastPersona,true);assert.equal(g.state.player.release.vanguard,true);g.state.phase='battle';let rule=g.skills.available('attack',{slot:'vanguard',targetSlot:'vanguard'})[0];assert.equal(await g.skills.run(rule,pick),true);assert.equal(g.state.player.field.frontLeft,undefined);assert.equal(g.state.opponent.field.frontLeft,undefined);rule=g.skills.available('battleEnd',{slot:'vanguard'})[0];assert.equal(await g.skills.run(rule,pick),true);assert.equal(g.state.player.driveDelta,-2);rule=g.skills.available('battleEnd',{slot:'vanguard'}).find(r=>r.divine);assert.ok(rule);assert.equal(await g.skills.run(rule,pick),true);assert.equal(g.state.player.driveDelta,0);assert.equal(g.state.player.divineUsed,true);
 // 各用語の移動先と枚数、置き直したユニットのターン1回を確認。
 for(const [text,check] of [
  ['【ソウルチャージ】(2)。',g=>assert.equal(g.state.player.soul.length,3)],
  ['【カウンターチャージ】(1)。',g=>assert.equal(g.state.player.damageDown.size,0)],
  ['相手のリアガードを1枚選び、バインドする。',g=>assert.equal(g.state.opponent.bind.length,1)],
  ['相手のリアガードを1枚選び、除外する。',g=>assert.equal(g.state.opponent.removed.length,1)]
 ]){cards.set('term',C('用語',1,'【起】【(R)】:'+text));g=make();g.state.phase='main';g.state.player.field.frontLeft='term';g.state.player.damageDown.add(0);const r=g.skills.available('main').find(r=>r.id==='term');assert.ok(r);assert.equal(await g.skills.run(r,pick),true);check(g);}
 g=make();g.state.phase='main';await g.skills.run(g.skills.available('main').find(r=>r.kind==='program'),pick);g.state.player.hand=['a'];assert.equal(g.call(0,'frontLeft'),true);assert.ok(g.skills.available('main').some(r=>r.kind==='program'));
 cards.set('unknown',C('未対応',1,'【起】【(R)】:条件不明なら、そのターン中、このユニットのパワー+10000。'));g.state.player.field.frontLeft='unknown';assert.equal(g.skills.available('main').some(r=>r.id==='unknown'),false);
 console.log('PASS: timing, atomic cancellation, costs, once/turn, ON/OFF, Vita alias/grant/divine, Rasetsu persona/retire/restand/drive');
})().catch(e=>{console.error(e);process.exitCode=1});

