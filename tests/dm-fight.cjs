const assert=require('node:assert/strict');const F=require('../デュエル・マスターズ/DMファイト/DM-fight-engine.js');
const cards=new Map([['a',{cardId:'a',name:'通常',cost:'1',power:'2000',civilization:['火'],cardTypes:['クリーチャー'],effect:''}],['b',{cardId:'b',name:'速攻',cost:'2',power:'3000',civilization:['火'],cardTypes:['クリーチャー'],effect:'スピードアタッカー\nW・ブレイカー'}],['c',{cardId:'c',name:'守り',cost:'1',power:'1000',civilization:['水'],cardTypes:['クリーチャー'],effect:'ブロッカー'}],['m',{cardId:'m',name:'多色',cost:'2',power:'2000',civilization:['火','水'],cardTypes:['クリーチャー'],effect:''}]]);
const deck={main:{a:15,b:15,c:10},hyper:{m:1},gr:{c:2}};
const g=F.start([deck,deck],cards,0,()=>.99),p=g.state.players[0],e=g.state.players[1];assert.equal(p.hand.length,5);assert.equal(p.shield.length,5);assert.equal(p.deck.length,30);
assert.ok(g.charge(p.hand[0].uid));assert.equal(p.mana.length,1);assert.equal(g.charge(p.hand[0].uid),false);
const c=p.hand[0];assert.ok(g.play(c.uid,g.autoMana(c)));g.next();assert.equal(g.attacks().length,0);g.next();assert.equal(e.hand.length,6);
g.next();g.next();g.next();assert.equal(p.hand.length,4);assert.equal(p.mana[0].tapped,false);g.next();g.next();assert.equal(g.attacks().length,1);
const atk=g.declare(c.uid,'player');assert.ok(atk);assert.equal(c.tapped,true);assert.equal(g.resolve(atk).length,1);assert.equal(e.shield.length,4);
const hyper=p.hyper[0];g.move(0,hyper.uid,'battle');g.move(0,hyper.uid,'grave');assert.ok(p.hyper.includes(hyper));assert.ok(!p.grave.includes(hyper));
const old=e.shield.splice(0);c.tapped=false;assert.ok(g.resolve(g.declare(c.uid,'player')));assert.equal(g.state.winner,0);
const h=F.start([deck,deck],cards);const me=h.state.players[0];const multi={uid:999,id:'m',tapped:false,face:'A'};assert.equal(h.payment(multi,[multi]),false);assert.equal(h.payment(multi,[multi,{uid:998,id:'a',tapped:false}]),true);
console.log('PASS DM fight: opening, charge, payment/colors, sickness, turn draw, shields, direct attack, hyper return');

