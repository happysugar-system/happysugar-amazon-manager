import {workType,yen,monthKey} from './model.mjs';
// One immutable work-order id per service. Creation and editing of the same SKU are separate charges.
export function costSummary(jobs,{month=monthKey(),store='',worker='',type=''}={}){
 const inScope=j=>(!store||j.store===store)&&(!worker||j.worker===worker)&&(!type||workType(j)===type);
 const byId=new Map(),conflicts=new Set();
 for(const j of jobs){if(!j.id){conflicts.add('missing-id');continue}if(byId.has(j.id)&&JSON.stringify(byId.get(j.id))!==JSON.stringify(j))conflicts.add(j.id);else byId.set(j.id,j)}
 const clean=[...byId.values()].filter(j=>!conflicts.has(j.id)&&inScope(j));
 const rows=clean.filter(j=>j.status==='approved'&&j.settlement?.target&&j.settlement.month===month&&yen(j.fee)!==null);
 const unset=clean.filter(j=>j.status==='approved'&&(!j.settlement||j.settlement.target&&!j.settlement.month));
 const invalid=clean.filter(j=>j.worker&&yen(j.fee)===null);
 const open=clean.filter(j=>['assigned','submitted','revision'].includes(j.status));
 const requested=clean.filter(j=>j.worker&&j.assignedAt&&Number.isFinite(Date.parse(j.assignedAt))&&monthKey(new Date(j.assignedAt))===month);
 const sum=a=>a.reduce((n,j)=>n+(yen(j.fee)??0),0);
 const group=key=>{const m=new Map();for(const j of rows){const k=key(j);let x=m.get(k);if(!x)m.set(k,x={key:k,count:0,total:0,paid:0,unpaid:0});const amount=yen(j.fee);x.count++;x.total+=amount;x[j.settlement.paid?'paid':'unpaid']+=amount}return [...m.values()].sort((a,b)=>b.total-a.total)};
 return {rows,unset,invalid,open,requested,conflicts:[...conflicts],total:sum(rows),paid:sum(rows.filter(j=>j.settlement.paid)),unpaid:sum(rows.filter(j=>!j.settlement.paid)),pending:sum(open),requestedTotal:sum(requested),byWorker:group(j=>j.worker),byStore:group(j=>j.store),byType:group(workType)};
}
