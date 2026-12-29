export const statuses={unassigned:'未配布',assigned:'制作中',submitted:'確認待ち',revision:'修正待ち',approved:'承認済み'};
export const slots=['MAIN','PT01','PT02','PT03','PT04','PT05','PT06','A+01','A+02','A+03','A+04','A+05','A+06'];
export const checks=['商品・色・サイズ・セット数量が一致','文字・誤字・画像構成に問題なし','全バリエーションの内容を確認','メイン画像の規約・画像枚数を確認','タイトル・5行ボレット・商品説明を確認'];
export const workers=['外注テストA','外注テストB','編集テストC'];
export const workTypes={image:'画像作成',edit:'画像編集'};
export const workType=j=>j.workType||'image';
export const workersFor=type=>type==='edit'?[workers[2]]:workers.slice(0,2);
export const editChecks=['指定された編集箇所が反映されている','商品・色・サイズ・セット数量に相違がない','完成画像フォルダの内容を確認'];
export const reviewChecks=j=>workType(j)==='edit'?editChecks:checks;
export const demoFee=j=>({basic:workType(j)==='edit'?70:100,quantity:1,extra:0});
export const yen=f=>f&&[f.basic,f.quantity,f.extra].every(v=>Number.isSafeInteger(v)&&v>=0)&&f.quantity>0&&Number.isSafeInteger(f.basic*f.quantity+f.extra)?f.basic*f.quantity+f.extra:null;
export const monthKey=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(now);
export const validMonth=m=>m===''||/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export function demoJobs(){const month=monthKey();const seed=[
{id:'D1',store:'HAPPYSUGAR',sku:'DEMO-HS-001',title:'透明バルーンスティック 100本セット',kind:'単品',members:[{sku:'DEMO-HS-001',label:'透明 / 100本'}],supplier:'',asin:'',instructions:'100本入りと使用用途が伝わる構成に。メインは白背景、実物の形状を維持。',status:'unassigned',worker:'',due:'',folder:'',files:[],listingTitle:'',bullets:'',description:'',review:[],history:[]},
{id:'D2',store:'Akaaka',sku:'DEMO-AK-P01',title:'収納ポーチ 色バリエーション',kind:'バリエーション',members:[{sku:'DEMO-AK-001',label:'黒 / 1個'},{sku:'DEMO-AK-002',label:'白 / 1個'}],supplier:'',asin:'',instructions:'黒と白の色差が明確な画像にする。',status:'assigned',worker:workers[0],due:'',folder:'',files:[],listingTitle:'',bullets:'',description:'',review:[],history:[]},
{id:'D3',store:'SunnyGlow',sku:'DEMO-SG-001',title:'ドロッパーボトル 10ml',kind:'セット商品',members:[{sku:'DEMO-SG-001',label:'本体 / 100個'},{sku:'DEMO-SG-C01',label:'漏斗 / 1個'}],supplier:'',asin:'',instructions:'容量と構成品を混同しない。',status:'submitted',worker:workers[1],due:'',folder:'',files:[...slots],listingTitle:'テストタイトル',bullets:'1: 容量\n2: 数量\n3: 材質\n4: 用途\n5: 注意点',description:'テスト説明文',review:[],history:[]},
{id:'D4',store:'HAPPYSUGAR',sku:'DEMO-HS-002',title:'小物収納ケース',kind:'単品',members:[{sku:'DEMO-HS-002',label:'クリア / 1個'}],supplier:'',asin:'',instructions:'実物の大きさを正確に表示。',status:'unassigned',worker:'',due:'',folder:'',files:[],listingTitle:'',bullets:'',description:'',review:[],history:[]}
 ,
{id:'E1',workType:'edit',store:'SunnyGlow',sku:'DEMO-SG-001',title:'ドロッパーボトル 10ml（画像編集）',kind:'セット商品',members:[{sku:'DEMO-SG-001',label:'本体 / 100個'},{sku:'DEMO-SG-C01',label:'漏斗 / 1個'}],supplier:'',asin:'',instructions:'既存の完成画像のサイズ表記を確認して修正。',status:'assigned',worker:workers[2],due:'',folder:'',sourceFolder:'デモ：制作済み画像フォルダ',edited:false,files:[],listingTitle:'',bullets:'',description:'',review:[],history:[]},
{id:'E2',workType:'edit',store:'Akaaka',sku:'DEMO-AK-P01',title:'収納ポーチ（画像編集）',kind:'バリエーション',members:[{sku:'DEMO-AK-001',label:'黒 / 1個'},{sku:'DEMO-AK-002',label:'白 / 1個'}],supplier:'',asin:'',instructions:'色別画像の表記を統一。',status:'unassigned',worker:'',due:'',folder:'',sourceFolder:'デモ：制作済み画像フォルダ',edited:false,files:[],listingTitle:'',bullets:'',description:'',review:[],history:[]},
{id:'E3',workType:'edit',store:'HAPPYSUGAR',sku:'DEMO-HS-003',title:'収納袋（編集済みサンプル）',kind:'単品',members:[{sku:'DEMO-HS-003',label:'1個'}],instructions:'サイズ表記を修正',status:'approved',worker:workers[2],due:'',folder:'デモ完成フォルダ',edited:true,files:[],listingTitle:'',bullets:'',description:'',review:editChecks,history:[],settlement:{month,paid:false,paidDate:'',target:true},approvedAt:month+'-03T03:00:00Z'}
];return seed.map(j=>({...j,workType:workType(j),...(j.worker?{fee:demoFee(j),assignedAt:month+'-01T03:00:00Z'}:{})}))}
export function visible(jobs,actor){return actor.role==='staff'?jobs:actor.role==='worker'?jobs.filter(j=>j.worker===actor.name&&j.status!=='unassigned'):[]}
export function missing(j){if(workType(j)==='edit')return [...(!String(j.folder||'').trim()?['完成画像フォルダ']:[]),...(!j.edited?['画像編集完了']:[])];return [...slots.filter(x=>!j.files.includes(x)),...(!j.listingTitle.trim()?['商品タイトル']:[]),...(j.bullets.split('\n').filter(x=>x.trim()).length!==5?['5行ボレット']:[]),...(!j.description.trim()?['商品説明']:[])]}
export function transition(job, actor, action, data={}, now=new Date().toISOString()){
  if(!visible([job],actor).length)throw Error('担当外の案件です');
  const j=structuredClone(job); const before=j.status;
  const staff=actor.role==='staff', worker=actor.role==='worker';
  if(action==='assign'&&staff&&before==='unassigned'){
    if(!workersFor(workType(j)).includes(data.worker))throw Error('担当者を選択してください');
    j.worker=data.worker;j.due=String(data.due||'');j.instructions=String(data.instructions||'');j.status='assigned';j.assignedAt=now;j.fee=structuredClone(data.fee??demoFee(j));if(yen(j.fee)===null)throw Error('報酬の入力が不正です');
  }else if(action==='save'&&worker&&['assigned','revision'].includes(before)){
    if(workType(j)==='edit'){j.folder=String(data.folder??j.folder);j.edited=data.edited===true;}else for(const k of ['listingTitle','bullets','description','folder'])j[k]=String(data[k]??j[k]);
    if(data.files!==undefined){if(!Array.isArray(data.files)||data.files.some(x=>!slots.includes(x)))throw Error('画像枠が不正です');j.files=[...new Set(data.files)]}
  }else if(action==='submit'&&worker&&['assigned','revision'].includes(before)){
    if(missing(j).length)throw Error('不足項目：'+missing(j).join('、'));
    j.status='submitted';j.review=[];
  }else if(action==='revise'&&staff&&before==='submitted'){
    if(!String(data.reason||'').trim())throw Error('修正理由を入力してください');j.status='revision';j.review=[];
  }else if(action==='approve'&&staff&&before==='submitted'){
    if(missing(j).length||!reviewChecks(j).every(x=>data.review?.includes(x)))throw Error('すべての確認項目をチェックしてください');j.status='approved';j.review=[...reviewChecks(j)];j.approvedAt=now;j.settlement={month:'',paid:false,paidDate:'',target:true};
  }else if(action==='settlement'&&staff&&before==='approved'){
    if(!validMonth(data.month)||typeof data.paid!=='boolean'||typeof data.target!=='boolean'||(data.paid&&(!data.month||!data.target||!/^\d{4}-\d{2}-\d{2}$/.test(data.paidDate||''))))throw Error('対象月・支払状況・支払日を確認してください');
    j.settlement={month:data.month,paid:data.paid,paidDate:data.paid?data.paidDate:'',target:data.target};
  }else throw Error('この操作はできません');
  j.history.push({time:now,actor:actor.name,action,from:before,to:j.status,reason:action==='revise'?String(data.reason):''});return j;
}

export function batchAssign(jobs,actor,{worker,count,days,store='',type='image',today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'})}){if(actor.role!=='staff'||!workersFor(type).includes(worker))throw Error('配布権限または担当者を確認してください');if(!Number.isInteger(count)||count<1||count>100||!Number.isInteger(days)||days<0||days>365)throw Error('配布数・納期日数を確認してください');const chosen=jobs.filter(j=>j.status==='unassigned'&&workType(j)===type&&(!store||j.store===store)).slice(0,count);if(chosen.length!==count)throw Error('未配布件数が不足しています。配布は行いません');const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);const due=d.toISOString().slice(0,10);const ids=new Set(chosen.map(j=>j.id));return jobs.map(j=>ids.has(j.id)?transition(j,actor,'assign',{worker,due,instructions:j.instructions}):j)}
