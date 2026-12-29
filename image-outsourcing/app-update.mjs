// Static release metadata, not a Supabase call. Never reload a modal or a busy operation.
export const APP_RELEASE='20261229-r2';
export function releaseUrl(current,latest,loaded=APP_RELEASE){
 if(typeof latest!=='string'||!/^\d{8}-[a-z0-9-]{1,40}$/.test(latest)||latest===loaded)return '';
 const u=new URL(current);
 if(u.searchParams.get('v')===latest)return '';
 u.searchParams.set('v',latest);return u.href;
}
let last=0,pending=null;
export async function checkRelease({force=false}={}){
 if(pending)return pending;
 if(!force&&Date.now()-last<60000)return false;
 last=Date.now();
 pending=(async()=>{try{
  const response=await fetch(new URL('./release.json?check='+Date.now(),location.href),{cache:'no-store',signal:AbortSignal.timeout(2500)});
  if(!response.ok)return false;
  const next=releaseUrl(location.href,(await response.json()).version);
  if(!next||document.querySelector('dialog[open]'))return false;
  location.replace(next);return true;
 }catch{return false}})().finally(()=>{pending=null});
 return pending;
}
