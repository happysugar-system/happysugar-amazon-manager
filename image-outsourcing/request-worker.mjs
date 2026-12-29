import {revisionSlotLabel} from './revision-ui.mjs?v=20261229-filenames';
const endpoint='https://osldblrpjmcpmxmucqwo.supabase.co/functions/v1/hs-outsourcing-read';
const apikey='sb_publishable_1UN1XO7BwV7hjCBqGldGLA_JE7VC4Sb';
const params=new URLSearchParams(location.hash.slice(1)),token=params.get('token')||'',targetType=params.get('type')||'';
const root=document.getElementById('workerRequest'),msg=document.getElementById('messageLive');
const el=(t,v,c)=>{const n=document.createElement(t);if(v!=null)n.textContent=v;if(c)n.className=c;return n};
function link(label,url){try{const u=new URL(url);if(u.protocol!=='https:')return el('span',label);const a=el('a',label,'action-link');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}catch{return el('span',label)}}
async function request(mode,data={}){const res=await fetch(endpoint,{method:'POST',headers:{apikey,'Content-Type':'application/json'},body:JSON.stringify({mode,token,targetType,...data}),referrerPolicy:'no-referrer'});const r=await res.json();if(!res.ok||r.message)throw Error(r.message||'依頼を確認できませんでした');return r}
function render(r){root.replaceChildren();msg.textContent='';const card=el('article',null,'live-card');card.append(el('div',r.target_name+' さん','eyebrow'),el('h2',r.title),el('p',r.store+' ｜ '+r.sku+' ｜ '+r.target_type,'small'),el('span',r.status==='submitted'?'再納品済み・スタッフ確認待ち':'修正依頼','tag'));
 const actions=el('div',null,'actions');if(r.competitor_url)actions.append(link('競合商品ページ',r.competitor_url));if(r.folder_url)actions.append(link('元の画像フォルダ',r.folder_url));if(r.reference_url)actions.append(link('参考画像・資料',r.reference_url));card.append(actions,el('h3','修正箇所と内容'));
 for(const x of r.instructions||[]){const b=el('div',null,'instruction-item');b.append(el('strong',revisionSlotLabel(x.slot)),el('span',x.location||'画像全体','small'),el('p',x.change,'info'));card.append(b)}
 if(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(r.screenshot||'')){const image=el('img',null,'annotate-canvas');image.src=r.screenshot;image.alt='スタッフが指定した修正箇所';card.append(el('h3','修正箇所の参考画像'),image)}
 root.append(card);
 if(r.status==='submitted'){root.append(el('p','再納品を受け付けました。スタッフの確認をお待ちください。','notice'));if(r.response_url)root.append(link('提出した画像フォルダ',r.response_url));return}
 const form=el('form',null,'live-card');form.append(el('h2','修正後の画像を提出'));const l1=el('label','変更した内容'),note=el('textarea');note.required=true;note.maxLength=1500;note.placeholder='どこをどう修正したか';l1.append(note);const l2=el('label','完成画像のGoogle Driveリンク'),url=el('input');url.type='url';url.required=true;url.placeholder='https://drive.google.com/...';l2.append(url);const submit=el('button','修正完了・提出');submit.type='submit';const status=el('p',null,'request-message');form.append(l1,l2,status,submit);root.append(form);form.onsubmit=async e=>{e.preventDefault();if(submit.disabled||!confirm('修正画像をスタッフへ提出しますか？'))return;submit.disabled=true;status.textContent='提出しています…';try{await request('worker_submit',{note:note.value.trim(),url:url.value.trim()});render({...r,status:'submitted',response_url:url.value.trim()})}catch(e){status.textContent=e.message;submit.disabled=false}};
}
async function init(){const typeOk=document.body.dataset.worker==='editor'?targetType==='画像編集':['画像作成','画像修正'].includes(targetType);if(!typeOk||!/^[a-f0-9]{64}$/.test(token)){msg.textContent='スタッフから届いた専用の依頼リンクを開いてください。';return}try{const r=await request('worker_read');render(r.request)}catch(e){msg.textContent=e.message}}
init();
