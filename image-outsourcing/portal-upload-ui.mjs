const el=(t,v,c)=>{const n=document.createElement(t);if(v!=null)n.textContent=v;if(c)n.className=c;return n};
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\.(?:jpe?g|png)$/i,'').replace(/[\s_　-]/g,'');
export function assignFiles(files,slots,saved=[],allowOrder=true){
 const used=new Set(),out=files.map(file=>({file,slot:'',status:'未保存',recognized:false}));
 for(const a of out){const matches=slots.filter(s=>s.aliases.some(x=>norm(x)===norm(a.file.name)));a.recognized=matches.length>0;if(matches.length===1&&!used.has(matches[0].slot)){a.slot=matches[0].slot;used.add(a.slot)}}
 // Unknown file names are assigned in the visible selection order only for one product folder.
 const folders=new Set(slots.map(s=>s.label.includes(' ｜ ')?s.label.split(' ｜ ')[0]:''));
 if(allowOrder&&folders.size===1){const occupied=new Set(saved.filter(x=>x.state==='saved').map(x=>x.slot));for(const a of out)if(!a.slot&&!a.recognized){const s=slots.find(x=>!used.has(x.slot)&&!occupied.has(x.slot));if(s){a.slot=s.slot;used.add(a.slot)}}}
 return out;
}
export function uploadPanel({group,slots,uploads=[],send,notify=()=>{},allowOrder=true}){
 const section=el('section',null,'live-card'),title=el('h3','画像をまとめて保存'),hint=el('p','画像を選択し、保存名を確認してから一括保存してください。PNG・JPG、1枚10MBまで。','small'),records=el('div'),rows=el('div'),status=el('p','','small'),input=el('input'),action=el('button','選んだ画像を一括保存'),clear=el('button','選択を取り消す','secondary'),replace=el('input');
 input.type='file';input.accept='image/jpeg,image/png,.jpg,.jpeg,.png';input.multiple=true;replace.type='checkbox';action.type=clear.type='button';
 const replaceLabel=el('label',' 既存の画像を差し替える（必要な場合のみ）');replaceLabel.prepend(replace);
 let entries=[],busy=false;const saved=new Map(uploads.map(x=>[x.slot,x]));
 function summary(){records.replaceChildren();if(saved.size){records.append(el('strong','保存済み・保存状況'));for(const r of saved.values())records.append(el('p',r.filename+' ｜ '+(r.state==='saved'?'保存済み':'再試行が必要'),'small'))}}
 function draw(){rows.replaceChildren();for(const a of entries){const line=el('div',null,'upload-row'),select=el('select');select.append(new Option('保存先を選択',''));for(const s of slots)select.append(new Option(s.label+' → '+s.stem,s.slot));select.value=a.slot;select.disabled=busy||a.status==='保存済み';select.onchange=()=>{a.slot=select.value;a.status='未保存';draw()};const ext=/\.png$/i.test(a.file.name)||a.file.type==='image/png'?'.png':'.jpg';const s=slots.find(x=>x.slot===a.slot);line.append(el('strong',a.file.name),select,el('p',s?'保存名：'+s.stem+ext+' ｜ '+a.status:a.status,'small'));rows.append(line)}action.disabled=busy||!entries.some(a=>a.status!=='保存済み');clear.disabled=busy;input.disabled=busy;replace.disabled=busy;notify(busy,entries.some(a=>a.status!=='保存済み'))}
 input.onchange=()=>{entries=assignFiles([...input.files],slots,[...saved.values()],allowOrder);status.textContent='';draw()};clear.onclick=()=>{entries=[];input.value='';status.textContent='';draw()};
 action.onclick=async()=>{
  const active=entries.filter(a=>a.status!=='保存済み');if(!active.length)return;
  if(entries.some(a=>!a.slot)||new Set(entries.map(a=>a.slot)).size!==entries.length){status.textContent='保存先が空欄または重複しています。画像ごとに選んでください。';return}
  if(active.some(a=>a.file.size>10*1024*1024||!a.file.size)){status.textContent='1枚10MB以下のPNG・JPGを選択してください。';return}
  if(!confirm(active.length+'枚を指定の商品フォルダに保存します。'+(replace.checked?'既存の同じ画像枠は差し替えます。':'')))return;
  busy=true;draw();let failed=0;
  for(let i=0;i<active.length;i++){const a=active[i];status.textContent=(i+1)+' / '+active.length+'枚目を保存中…';a.status='保存中';draw();try{const r=await send(a.file,a.slot,replace.checked);a.status='保存済み';saved.set(a.slot,{...r,state:'saved'});summary()}catch(e){a.status=e.message||'保存失敗';failed++}draw()}
  busy=false;status.textContent=failed?failed+'枚の保存ができませんでした。内容を確認して再試行してください。':'すべて保存しました。納品完了・提出を押してください。';draw();
 };
 summary();section.append(title,hint,records,input,rows,replaceLabel,action,clear,status);draw();return section;
}
