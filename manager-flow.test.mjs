import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
const text=html.slice(html.lastIndexOf('<script type="module">'),html.lastIndexOf('</script>'));
function slice(a,b){return text.slice(text.indexOf(a),text.indexOf(b,text.indexOf(a)+a.length))}
const context=vm.createContext({console,Date,Map,Set});
vm.runInContext(`
const savedCorrections=new Map(),registrationRequests=new Map(),specReceipts=new Map(),specQueued=new Map();
const outcomes={},dispositionLabels={};
function imageLabel(j){return j.imageError?'image error':''}
function aplusLabel(){return ''} function actionGuidance(){return 'check'} function progressLabel(){return 'running'}
`+slice('function savedCorrectionPending(', 'function approvalAvailable(')+slice('function approvalAvailable(', 'function actionGuidance(')+slice('function variationBatchPending(', 'const variationBatchJobs='), context);
const evalIn=s=>vm.runInContext(s,context);
const job={id:'one',status:'draft',stage:'validation',updated_at:'2026-12-19T00:00:00Z',checkpoint:{node_manual_review:true,node_review_detail:{kind:'variation'},node_progress:{phase:'finished'},node_waiting_for_specs:true}};
const asJob=j=>JSON.stringify(j);
test('single/set/variation stale row after successful save is processing, next validation failure is attention',()=>{
 for(const type of ['single','set','variation']){
 const j={...job,id:type,source_data:{product_type:type},imageError:true};
 evalIn('markCorrectionSaved('+asJob(j)+')');
 assert.equal(evalIn('jobView('+asJob(j)+').group'),'waiting');
 const newer={...j,updated_at:'2026-12-19T00:01:00Z'};
 assert.equal(evalIn('jobView('+asJob(newer)+').group'),'attention');
 }
});
test('durable group recheck remains processing with expired old claim timestamp',()=>{
 const j={...job,checkpoint:{...job.checkpoint,node_variation_review:true,node_preflight_resume:true,node_child_spec_recheck:{saved_at:'2026-12-19T00:00:00Z',claimed_at:'2026-12-19T00:01:00Z'}}};
 assert.equal(evalIn('jobView('+asJob(j)+').group'),'waiting');
});
test('retained variation price approval does not require an old preview',()=>{
 const j={...job,checkpoint:{...job.checkpoint,node_variation_review:true,registration_proposal:{node:true,kind:'variation',confirmed:false,validated_at:'token',price:1200,price_revision:'r',preview_submission_id:null},node_price_revision:'r'}};
 evalIn("registrationRequests.set('one','token')");
 assert.equal(evalIn('priceApproved('+asJob(j)+')'),true);
 assert.equal(evalIn('approvalAvailable('+asJob(j)+')'),false);
 const changed={...j,checkpoint:{...j.checkpoint,node_price_revision:'next'}};
 assert.equal(evalIn('priceApproved('+asJob(changed)+')'),false);
 evalIn("registrationRequests.clear()");
 assert.equal(evalIn('priceApproved('+asJob(j)+')'),false);
});
test('finished job wins over a local correction marker',()=>{
 const j={...job,status:'completed',asin:'ASIN',fnsku:'FNSKU',aplus_status:'APPROVED',checkpoint:{listing_registered:true,master_synced:true}};
 evalIn('markCorrectionSaved('+asJob(job)+')');
 assert.equal(evalIn('jobView('+asJob(j)+').group'),'completed');
});
