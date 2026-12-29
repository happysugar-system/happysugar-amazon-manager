export const BOOKS=Object.freeze({
 HAPPYSUGAR:{name:'今',id:'1IfjlGEQ3kIO9zMGd_NaG9GuGVPTzAM-J0UzIW9qBicY',sheet:480780645},
 Akaaka:{name:'山田',id:'1S0qH0v7e2tczvMYSpN5kprRl88PelxVdYAW-DBvMKDw',sheet:1064735527},
 SunnyGlow:{name:'坂井',id:'1RwbWj4noiRSLVcdOZ4pifa9CU25nTJ7bXjqiO6cMYE0',sheet:206583454}
});
export const TAB='セラーリスト';
export function bookFor(profile,access){
 if(!profile?.active||!access?.store||!Object.hasOwn(BOOKS,access.store))return null;
 const b=BOOKS[access.store];return b.name===profile.display_name?b:null;
}
export function canonical(raw){
 try{const u=new URL(String(raw||'').trim());if(!['amazon.co.jp','www.amazon.co.jp'].includes(u.hostname)||!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port)return null;
 const ids=['seller','me','merchant'].map(k=>u.searchParams.get(k)).filter(Boolean).map(x=>x.toUpperCase());
 if(ids.length&&/^[A-Z0-9]{8,20}$/.test(ids[0])&&ids.every(x=>x===ids[0]))return 'https://www.amazon.co.jp/sp?seller='+ids[0];
 if(!ids.length&&/^\/stores\/.+/i.test(u.pathname))return 'https://www.amazon.co.jp'+u.pathname;
 }catch{}return null;
}
const val=x=>x==null?'':String(x);
export function plan(rows,record){
 const h=rows[0]||[];if(h[1]!=='ブランド名'||h[2]!=='レジリエンスストア'||h[4]!=='会社名'||h[5]!=='代表者名'||(h[3]&&h[3]!=='セラーURL')||(h[6]&&h[6]!=='セラー名')||(h[7]&&h[7]!=='アプリ管理ID'))throw Error('header');
 // Never occupy cells to the right of the legacy list unless their headings match.
 if(rows.slice(1).some(r=>(r[6]&&!h[6])||(r[7]&&!h[7])))throw Error('header');
 const url=canonical(record.seller_url);if(!url)throw Error('url');
 const tagged=[],matched=[];
 rows.slice(1).forEach((r,i)=>{if(r[7]===record.id)tagged.push(i+2);if(canonical(r[3])===url)matched.push(i+2)});
 if(tagged.length>1||(!tagged.length&&matched.length>1))throw Error('duplicate');
 const n=tagged[0]||matched[0]||rows.length+1;
 const old=rows[n-1]||[];
 if(old[7]&&old[7]!==record.id)throw Error('duplicate');
 if(tagged.length&&canonical(old[3])!==url)throw Error('conflict');
 if(old.slice(1,8).some(x=>typeof x==='string'&&x.startsWith('=')))throw Error('formula');
 const requested=[record.brand,record.resilience,url,record.company,record.representative,record.seller_name,record.id].map(val);
 // Legacy row preserves nonempty historical values if user leaves input blank.
 const values=requested.map((v,i)=>tagged.length||v||!old[i+1]?v:old[i+1]);
 const header=[];if(!h[6])header.push({range:'G1',values:[['セラー名']]});if(!h[7])header.push({range:'H1',values:[['アプリ管理ID']]});
 return {row:n,values,header};
}
export function legacySellers(rows){
 const h=rows[0]||[];if(h[1]!=='ブランド名'||h[2]!=='レジリエンスストア'||h[4]!=='会社名'||h[5]!=='代表者名')throw Error('header');
 return rows.slice(1).flatMap((r,i)=>r[7]&&h[7]==='アプリ管理ID'?[]:r.slice(1,7).some(x=>x!==null&&x!==undefined&&x!=='')?[{row:i+2,brand:val(r[1]),resilience:val(r[2]),seller_url:val(r[3]),company:val(r[4]),representative:val(r[5]),seller_name:val(r[6])}]:[]);
}
