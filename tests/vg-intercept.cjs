const assert=require('node:assert/strict'),B=require('../ヴァンガード/VGミッションファイト/mission-battle.js');
const cards=new Map([['v',{name:'V',grade:1,power:10000,cardType:'ノーマルユニット'}],['i',{name:'I',grade:2,power:10000,shield:5000,cardType:'ノーマルユニット'}],['h',{name:'H',grade:0,power:5000,shield:10000,cardType:'トリガーユニット'}]]);
const side={field:{vanguard:'v',frontLeft:'i',frontRight:'i',backCenter:'i'},hand:[{cardId:'h',count:1}],remainingMain:[{cardId:'v',count:20}]};
(async()=>{for(const abilities of [true,false]){
const g=B.start({abilities,player:side,opponent:side},cards);g.state.phase='battle';g.state.turn='opponent';g.state.player.rested.add('frontLeft');
let opts=g.guardOptions(g.state.player,'frontRight');assert.equal(opts.filter(o=>o.source==='field').length,1);assert.equal(opts.find(o=>o.source==='field').slot,'frontLeft');
g.state.player.locked.add('frontLeft');assert.equal(g.guardOptions(g.state.player,'frontRight').length,1);g.state.player.locked.clear();
const picks=g.guardOptions(g.state.player).map(o=>o.index);let viewed;
const result=await g.enemyAttack('vanguard',picks,'vanguard',null,{guard:async data=>{viewed=data;}});
assert.equal(result.guardians.length,3);assert.equal(result.blocked,true);assert.equal(viewed.guardSources.filter(o=>o.source==='field').length,2);
assert.equal(g.state.player.field.frontLeft,undefined);assert.equal(g.state.player.field.frontRight,undefined);assert.equal(g.state.player.field.backCenter,'i');assert.equal(g.state.player.drop.filter(id=>id==='i').length,2);assert.equal(g.state.player.rested.has('frontLeft'),false);
const n=B.start({abilities,player:side,opponent:side},cards);n.state.phase='battle';n.state.turn='opponent';const invalid=await n.enemyAttack('vanguard',[1,1],'frontLeft');assert.equal(invalid.guardians.length,0,'attacked unit cannot intercept itself');assert.equal(n.state.player.drop.filter(id=>id==='i').length,1,'target retires only through the battle');
const npc=B.start({abilities,player:side,opponent:{...side,hand:[]}},cards);npc.state.phase='battle';
const auto=await npc.attack('vanguard',false);assert.ok(auto.guardSources.some(o=>o.source==='field'),'NPC can intercept without any hand guards');assert.equal(auto.blocked,true);
}console.log('PASS: intercept ON/OFF, rested, locked, attacked target exclusion, combined guards, source metadata, drop and rear cleanup');})().catch(e=>{console.error(e);process.exitCode=1});
