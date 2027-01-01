export const STORES=['HAPPYSUGAR','AKAAKA','SUNNYGLOW'];
const iso=t=>new Date(t).toISOString().slice(0,10);
const dt=s=>Date.parse(s+'T00:00:00Z');
const DAY=86400000;
export function desiredMonths(today){
 const t=new Date(dt(today)),y=t.getUTCFullYear(),m=t.getUTCMonth(),cutoff=iso(dt(today)-2*DAY);
 return Array.from({length:6},(_,i)=>({from:iso(Date.UTC(y,m-1-i,1)),to:iso(Date.UTC(y,m-i,0))})).filter(w=>w.to<=cutoff);
}
const n=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
const money=x=>x?.currencyCode==='JPY'?n(x.amount):null;
const asin=x=>typeof x==='string'&&/^[A-Z0-9]{10}$/.test(x);
export function normalize(data,from,to){
 const spec=data?.reportSpecification;
 if(spec?.reportType!=='GET_SALES_AND_TRAFFIC_REPORT'||spec?.reportOptions?.asinGranularity!=='CHILD'||String(spec.dataStartTime).slice(0,10)!==from||String(spec.dataEndTime).slice(0,10)!==to)throw Error('REPORT_SCOPE_MISMATCH');
 if(!Array.isArray(data.salesAndTrafficByAsin)||!Array.isArray(data.salesAndTrafficByDate))throw Error('REPORT_SCHEMA');
 const days=new Set();
 for(const d of data.salesAndTrafficByDate){if(typeof d.date!=='string'||d.date<from||d.date>to||days.has(d.date))throw Error('REPORT_DATE_MISMATCH');days.add(d.date)}
 if(days.size!==(dt(to)-dt(from))/DAY+1)throw Error('REPORT_INCOMPLETE_DATES');
 const items=[],seen=new Set(),parents=new Map();
 for(const x of data.salesAndTrafficByAsin){
   const child=x.childAsin,parent=x.parentAsin,s=x.salesByAsin,t=x.trafficByAsin;
   const pair=parent+'|'+child;
   if(!asin(child)||!asin(parent)||seen.has(pair))throw Error('REPORT_ASIN_AMBIGUOUS');
   seen.add(pair);parents.set(child,(parents.get(child)||0)+1);
   const r={parentAsin:parent,asin:child,sales:money(s?.orderedProductSales),units:n(s?.unitsOrdered),orders:n(s?.totalOrderItems),refunds:n(s?.unitsRefunded),sessions:n(t?.sessions),pageviews:n(t?.pageViews),buybox:n(t?.buyBoxPercentage??t?.featuredOfferPercentage)};
   if([r.sales,r.units,r.sessions].some(v=>v===null))throw Error('REPORT_METRIC_MISSING');
   items.push(r);
 }
 const multiParent=[...parents.values()].filter(n=>n>1).length;
 const sum=(arr,f)=>arr.reduce((v,x)=>v+f(x),0);
 const daily=data.salesAndTrafficByDate.map(x=>({sales:money(x.salesByDate?.orderedProductSales),units:n(x.salesByDate?.unitsOrdered)}));
 const totals={sales:sum(items,x=>x.sales),units:sum(items,x=>x.units),dailySales:daily.every(x=>x.sales!==null)?sum(daily,x=>x.sales):null,dailyUnits:daily.every(x=>x.units!==null)?sum(daily,x=>x.units):null};
 const reconciled=totals.dailySales!==null&&totals.dailyUnits!==null&&Math.abs(totals.sales-totals.dailySales)<0.01&&totals.units===totals.dailyUnits;
 if(multiParent&&!reconciled)throw Error('REPORT_MULTI_PARENT_TOTAL_MISMATCH');
 return {items,days:days.size,conflicts:0,multiParent,totals,reconciled,granularity:'CHILD',source:'GET_SALES_AND_TRAFFIC_REPORT'};
}
export function selectJob(wanted,jobs,now){
 const by=new Map(jobs.map(x=>[x.data_from,x]));
 // A claimed request may have been accepted by Amazon, so never automatically recreate it.
 if(jobs.some(j=>['creating','reading'].includes(j.status)&&now-Date.parse(j.checked_at)<5*60*1000))return null;
 const pending=wanted.map(w=>({w,j:by.get(w.from)})).find(x=>x.j?.status==='pending'&&(!x.j.next_attempt_at||Date.parse(x.j.next_attempt_at)<=now));
 if(pending)return pending;
 const retry=wanted.map(w=>({w,j:by.get(w.from)})).find(x=>x.j?.status==='error'&&x.j.error_code==='HTTP_429'&&!x.j.report_id&&x.j.attempts<3&&Date.parse(x.j.next_attempt_at)<=now);
 if(retry&&!jobs.some(j=>['creating','reading','pending'].includes(j.status)))return retry;
 if(jobs.some(j=>j.status==='pending'||j.status==='creating'||j.status==='reading'))return null;
 return wanted.map(w=>({w,j:by.get(w.from)})).find(x=>!x.j)||null;
}
