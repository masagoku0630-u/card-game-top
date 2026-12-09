const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('ヴァンガード/VGデッキ作成/VG-Deck-top.js','utf8');
const start=code.indexOf('      recipeButton.addEventListener("click", () => {');
const end=code.indexOf('\n      });',start)+9;
const recipe={recipeId:'kanami-001'};
let click,opened;
vm.runInNewContext(code.slice(start,end),{
 recipeButton:{addEventListener(type,fn){click=fn;}},recipe,
 sessionStorage:{setItem(){throw new Error('QuotaExceededError');}},
 openDeckRecipePopup(value){opened=value;}
});
click();assert.equal(opened,recipe);
console.log('PASS: recipe viewing works even when session storage is unavailable');
