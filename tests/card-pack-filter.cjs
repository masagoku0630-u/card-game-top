const fs=require('fs'),vm=require('vm'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
for(const base of ['VG/VGカードリスト','DM/DMカードリスト']){
 const s=fs.readFileSync(path.join(root,base,'search.js'),'utf8'),vg=base.startsWith('VG/');
 // Extract complete named functions without executing unrelated page initialization.
 function extract(source,name){const start=source.indexOf('function '+name+'(');let i=source.indexOf('{',start),n=1,j=i+1;for(;n;j++){if(source[j]==='{')n++;if(source[j]==='}')n--;}return source.slice(start,j);}
 const select={value:'',options:[],replaceChildren(o){this.options=[o];this.value='';},add(o){this.options.push(o);}};
 const keyword={value:''};let result;
 const c={console,Option:function(text,value){this.text=text;this.value=value;},document:{getElementById:id=>id==='packFilter'?select:null,querySelector:()=>null},keyword,keywordNameOnly:{checked:false},selectedGrades:[],selectedNations:[],selectedCardTypes:[],selectedTriggerTypes:[],selectedRegulation:'',selectedCosts:[],selectedPowers:[],selectedCivilizations:[],selectedRarities:[],costInput:{value:''},powerInput:{value:''},matchesListRegulation:()=>true,displayCards:r=>result=r,CARD_SET_ORDER:['A','B'],CARD_PACKS:{A:'商品A'},cards:[{cardId:'A/1',name:'共通',grade:1},{cardId:'B/1',name:'別名',grade:1},{cardId:'A/2',name:'別名',grade:2}],getCardSet:id=>id.split('/')[0]};
 vm.createContext(c);
 if(vg){
  c.VGCardMetadata=require(path.join(root,base,'card-metadata.js'));
  vm.runInContext(extract(fs.readFileSync(path.join(root,base,'card-sort.js'),'utf8'),'populateVGPackOptions'),c);
 }
 vm.runInContext(extract(s,'populatePackFilter')+'\n'+extract(s,'filterCards'),c);
 c.populatePackFilter();assert.equal(select.options.length,3);assert.equal(select.options[1].text,'商品A');select.value='A';c.filterCards();assert.deepEqual(Array.from(result,r=>r.cardId),['A/1','A/2']);keyword.value='別名';c.filterCards();assert.deepEqual(Array.from(result,r=>r.cardId),['A/2']);select.value='';c.filterCards();assert.equal(result.length,2);keyword.value='';c.cards.push({cardId:'NEW/1',name:'新商品'});c.populatePackFilter();assert.ok(select.options.some(o=>o.value==='NEW'));select.value='NEW';c.filterCards();assert.equal(result[0].cardId,'NEW/1');
 const reset=s.slice(s.indexOf('resetButton.addEventListener('));assert.match(reset,/getElementById\('packFilter'\)\.value = ''/);
 console.log('PASS: '+base+' pack choices, combined search, clear, unknown/new packs, reset wiring');
}
