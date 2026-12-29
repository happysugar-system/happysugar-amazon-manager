// Closed data-only adapters. No Apps Script bridge or network access.
import {legacyRuntime} from './legacy.mjs';
const check=(ok,message='isolated assertion')=>{if(!ok)throw Error(message)};
const eq=(a,b)=>check(a===b,'isolated assertion');
export function createRuntime(){
const books=new Map(),folders=[];
class Range{
 constructor(sh,r,c,n=1,m=1){Object.assign(this,{sh,r,c,n,m})}
 getValues(){return Array.from({length:this.n},(_,i)=>Array.from({length:this.m},(_,j)=>this.sh.a[this.r+i-1]?.[this.c+j-1]??''))}
 getDisplayValues(){return this.getValues().map(r=>r.map(String))}
 getFormulas(){return this.getValues().map(r=>r.map(v=>typeof v==='string'&&v.startsWith('=')?v:''))}
 getValue(){return this.getValues()[0][0]} getDisplayValue(){return String(this.getValue())}
 setValues(v){eq(v.length,this.n);for(let i=0;i<this.n;i++){eq(v[i].length,this.m);for(let j=0;j<this.m;j++){let n=this.r+i-1;this.sh.a[n]??=[];this.sh.a[n][this.c+j-1]=v[i][j]}}return this}
 setValue(v){return this.setValues(Array.from({length:this.n},()=>Array(this.m).fill(v)))}
 setFormula(v){return this.setValue(v)} clearContent(){return this.setValue('')} getRow(){return this.r} getColumn(){return this.c} getNumRows(){return this.n} getNumColumns(){return this.m}
 setBackground(){return this} setNumberFormat(){return this} setWrapStrategy(){return this} setDataValidation(){return this} clearDataValidations(){return this} setFontColor(){return this} setFontWeight(){return this} setHorizontalAlignment(){return this} setVerticalAlignment(){return this} createFilter(){return this} insertCheckboxes(){return this}
}
class Sheet{
 constructor(name){this.name=name;this.a=[];this.id=Math.floor(Math.random()*1000000)}
 getName(){return this.name} getSheetId(){return this.id} getLastRow(){let n=this.a.length;while(n>0&&!this.a[n-1]?.some(v=>v!==''&&v!==null&&v!==undefined))n--;return n} getLastColumn(){return Math.max(0,...this.a.map(r=>r.length))} getMaxRows(){return Math.max(100,this.getLastRow())} getMaxColumns(){return Math.max(100,this.getLastColumn())} getRange(r,c,n=1,m=1){return new Range(this,r,c,n,m)}
 getDataRange(){return this.getRange(1,1,Math.max(1,this.getLastRow()),Math.max(1,this.getLastColumn()))} appendRow(v){this.getRange(this.getLastRow()+1,1,1,v.length).setValues([v]);return this} setFrozenRows(){return this} setColumnWidths(){return this} insertColumnsAfter(){return this} insertColumnAfter(){return this} insertRowsAfter(){return this} setColumnWidth(){return this} autoResizeColumns(){return this}
}
class Book{constructor(id){this.id=id;this.s=new Map()}getSheetByName(n){return this.s.get(n)||null}insertSheet(n){check(!this.s.has(n), "duplicate tab");let s=new Sheet(n);this.s.set(n,s);return s}getSheets(){return [...this.s.values()]}getId(){return this.id}}
const runtime=legacyRuntime({
SpreadsheetApp:{openById(id){check(['QA_MAIN','QA_MASTER','QA_FBA','QA_NEW','QA_SUP','QA_SUPPORT','QA_IMAGE'].includes(id),'isolated book only');if(!books.has(id))books.set(id,new Book(id));return books.get(id)},flush(){},WrapStrategy:{CLIP:'CLIP'},newDataValidation(){let b={requireValueInList(){return b},setAllowInvalid(){return b},build(){return {}}};return b}},
LockService:{getScriptLock(){return {waitLock(){},releaseLock(){}}}},Logger:{log(){}},
Utilities:{formatDate(d,tz,fmt){return d.toISOString().slice(0,fmt.includes('HH')?19:10).replace('T',' ')},getUuid(){return crypto.randomUUID()}},
Session:{getScriptTimeZone(){return 'Asia/Tokyo'}},
DriveApp:{getFolderById(id){check(id==='QA_FOLDER');return {createFolder(name){folders.push(name);return {getUrl(){return 'https://example.invalid/qa/'+encodeURIComponent(name)}}}}}}
});
return {...runtime,rows(name){for(const b of books.values()){const s=b.s.get(name);if(s)return s.getDataRange().getValues()}throw Error('isolated sheet not found: '+name)},tabs(){const all={};for(const b of books.values())for(const [name,s] of b.s){check(!Object.hasOwn(all,name),'duplicate tab');all[name]=s.getDataRange().getValues()}return all},folders};
}
