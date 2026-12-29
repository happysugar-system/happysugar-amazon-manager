"""Build a private cost packet from original statements and product master.
All files stay local. Missing/ambiguous evidence is a hold, never a zero cost.
The delivery line is the settlement ledger; the original order supplies FX and identity.
"""
from collections import defaultdict
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
import csv,json,re,sys,os
from evidence import parse_order,parse_delivery,parse_permit,parse_invoice,reconcile,norm,decimal,signature
from intake import rows_from_file

ACCOUNTS={'HAPPYSUGAR','Akaaka','SunnyGlow'}
def account(ref,stores):
    try:return stores[ref.rsplit('-',1)[1]]
    except (KeyError,IndexError):raise ValueError('店舗番号未確認')
def parts(text):return [norm(s) for s in re.split(r'[,、;\n]+',norm(text)) if norm(s)]
def master_read(path):
    tables=list(rows_from_file(Path(path)))
    rows=next(r for _,r in tables if r and {'ASIN','OurSKU','構成SKU','構成数量','アカウント'}<=set(map(norm,r[0])))
    h=list(map(norm,rows[0]));out=[]
    for row in rows[1:]:
        r={k:norm(row[i]) if i<len(row) else '' for i,k in enumerate(h)}
        if r.get('OurSKU') and r.get('アカウント'):out.append(r)
    return out

def quote_option(row):
    s=row['options']
    if not s:return Decimal(0)
    matches=re.findall(r'(\d+(?:\.\d+)?)\s*\*[^\n]*?\(([\d.]+)元(?:/点)?\)',s)
    nonempty=[x for x in s.splitlines() if x.strip()]
    if len(matches)!=len(nonempty):return None
    return sum((decimal(q)*decimal(u) for q,u in matches),Decimal(0))

def apportioned(total,weights):
    n=int((total*100).quantize(Decimal(1),rounding=ROUND_HALF_UP));den=sum(weights)
    if not den:raise ValueError('配賦数量が0')
    shares=[n*w//den for w in weights];rem=n-sum(shares)
    for i in sorted(range(len(weights)),key=lambda i:(-(n*weights[i]%den),i))[:rem]:shares[i]+=1
    return [Decimal(s)/100 for s in shares]

def actual_fees(rows,field,quoted,purchased):
    """If a partial delivery repeats the full purchase charge, spread it over the
    purchased quantity (retain unshipped balance). Otherwise use settled amounts.
    Mixed contradictory allocations are flagged rather than silently doubled."""
    vals=[decimal(r[field]) for r in rows];qty=[int(r['quantity']) for r in rows]
    if quoted is not None and quoted>0 and any(q<purchased and v==quoted for q,v in zip(qty,vals)):
        if any(v not in (0,quoted) and abs(v-quoted*q/purchased)>Decimal('0.02') for q,v in zip(qty,vals)):
            raise ValueError('分割出荷の費用配賦が競合')
        return apportioned(quoted,qty+[purchased-sum(qty)])[:-1],True
    if len(rows)>1 and quoted is not None and sum(vals)>quoted+Decimal('0.02'):
        raise ValueError('分割出荷の費用総額が発注明細を超過')
    return vals,False

def pack_remark(s):
    found=set(map(int,re.findall(r'(\d+)\s*個(?:で)?\s*1(?:組|セット)',norm(s))))
    if len(found)>1:raise ValueError('セット数量の記載が競合')
    return next(iter(found),None)
def component_matches(row,part):
    # Rakumart uses a Chinese attribute key, but the master stores its value.
    att=norm(row.get('attribute','')).casefold()
    keys=[norm(part.get(k,'')).casefold() for k in ('色','サイズ') if norm(part.get(k,''))]
    return bool(keys) and all(k in att for k in keys)

def group_rows(rows,master,issues,notes):
    byasin=defaultdict(list);by_sku=defaultdict(list)
    for m in master:
        a=norm(m.get('アカウント','')).casefold()
        if m.get('ASIN'):byasin[(a,m['ASIN'])].append(m)
        by_sku[(a,m['OurSKU'])].append(m)
    groups=defaultdict(list);current=None
    for r in rows:
        a=r['account'].casefold()
        if r['asin']:
            hits=byasin[(a,r['asin'])]
            if len(hits)!=1:issues.append('商品マスターが未登録または重複：'+r['asin']);current=None;continue
            m=hits[0];ss=parts(m['構成SKU']);qq=parts(m['構成数量'])
            try:
                if not ss or len(ss)!=len(qq) or len(ss)!=len(set(ss)):raise ValueError()
                ps=[(s,int(q)) for s,q in zip(ss,qq)]
                if any(q<=0 for _,q in ps):raise ValueError()
            except ValueError:issues.append('商品マスターの構成数量が不明：'+r['asin']);current=None;continue
            current=(m,ps,r['order'],int(r['line']))
            groups[m['OurSKU']].append((r,m,ps))
        elif current and current[2]==r['order'] and int(r['line'])==current[3]+1 and len(current[1])>1:
            m,ps,order,_=current;groups[m['OurSKU']].append((r,m,ps));current=(m,ps,order,int(r['line']))
        else:issues.append('ASINなしの商品のセット紐付け未確認');current=None
    output=[]
    for sku,entries in groups.items():
        m=entries[0][1];ps=entries[0][2];rs=[r for r,_,_ in entries]
        if len(ps)==1:
            q=ps[0][1];explicit={pack_remark(r['remark']) for r in rs}-{None}
            if len(explicit)>1:issues.append('配送書のセット数量が競合：'+sku);continue
            if explicit and next(iter(explicit))!=q:
                n=next(iter(explicit));total=sum(r['quantity'] for r in rs)
                label_counts={int(v) for r in rs for v in re.findall(r'商品ラベル貼り付け\s*\*\s*(\d+)',r['options'])}
                # Override only for this shipment when separate label count corroborates the explicit remark.
                if n<=0 or total%n or int(total/n) not in label_counts or len({r['label'] for r in rs})!=1 or not rs[0]['label'] or any(pack_remark(r['remark'])!=n for r in rs):
                    issues.append('配送書と商品マスターのセット数量不一致：'+sku);continue
                notes.append(f'{sku}：原本の{n}個組を採用（マスター{q}個・原本ラベル数一致。マスター自体は未変更）');q=n
            ps=[(ps[0][0],q)]
            mapping=[ps[0]]*len(rs)
        else:
            mapping=[]
            for r in rs:
                matches=[]
                for s,q in ps:
                    hit=by_sku[(r['account'].casefold(),s)]
                    if len(hit)==1 and component_matches(r,hit[0]):matches.append((s,q))
                if len(matches)!=1:issues.append('異種セット構成品を特定できません：'+sku);break
                mapping.append(matches[0])
            if len(mapping)!=len(rs):continue
        if len(ps)>1 and not any('組合' in r['remark'] or 'セット' in r['remark'] for r in rs if r['asin']):
            issues.append('異種セットの梱包表示が不明：'+sku);continue
        output.append((sku,ps,list(zip(rs,mapping))))
    return output

def build(orders,deliveries,permits,invoices,master,as_of=None,stores=None):
    stores=stores or json.loads(os.environ.get('COST_STORE_IDS','{}'))
    if not stores or any(not re.fullmatch(r'\d+',s) for s in stores) or not set(stores.values())<=ACCOUNTS or len(set(stores.values()))!=len(stores):raise ValueError('店舗対応設定を確認してください')
    # Inputs are parsed documents (not mutable global project data).
    packet=dict(orders=[],shipments=[],products=[],documents=[],sourceCandidates=[],asOf=as_of or date.today().isoformat())
    idx=defaultdict(list);seen=set();errors=defaultdict(list);notes=defaultdict(list);contexts={};allrows=defaultdict(list)
    for o in orders:
        if o['sha256'] in seen:continue
        seen.add(o['sha256']);a=account(o['order'],stores)
        for r in o['rows']:idx[(a,o['order'],r['line'])].append((o,r))
    seen.clear()
    for d in deliveries:
        if d['sha256'] in seen:continue
        seen.add(d['sha256']);a=account(d['delivery'],stores);k=(a,d['tracking'])
        if k in contexts:errors[k].append('配送番号が同じ別原本：最新版を確認');continue
        contexts[k]=d
        for r in d['rows']:
            r=dict(r,account=a,tracking=d['tracking'],delivery=d['delivery'])
            if account(r['order'],stores)!=a:errors[k].append('店舗情報不一致');continue
            oid=(a,r['order'],r['line'])
            if any(x['tracking']==r['tracking'] for x in allrows[oid]):errors[k].append('同一配送内の発注明細が重複');continue
            allrows[oid].append(r)
    accepted=defaultdict(list)
    for oid,rr in allrows.items():
        rr.sort(key=lambda r:(r['tracking'],r['ordinal']))
        src=idx.get(oid,[]);ks=[(r['account'],r['tracking']) for r in rr]
        if len(src)!=1:
            for k in ks:errors[k].append('発注明細が未取得または複数版：'+oid[1]+' / '+oid[2])
            continue
        o,line=src[0]
        try:
            if any(r['asin']!=line['asin'] or decimal(r['unit'])!=decimal(line['unit']) or (r['label'] and line['label'] and r['label']!=line['label']) for r in rr):raise ValueError('ASIN・ラベル・商品単価に差異')
            qs={r['purchased'] for r in rr}
            if len(qs)!=1:raise ValueError('購入数量が配送間で不一致')
            purchased=int(next(iter(qs)))
            if purchased<=0 or any(r['quantity']!=int(r['quantity']) or r['quantity']<=0 or r['purchased']!=purchased for r in rr) or sum(r['quantity'] for r in rr)>purchased:raise ValueError('出荷数量が購入数を超過または不正')
            if purchased>line['quantity']:raise ValueError('配送購入数が発注数を超過')
            if purchased!=line['quantity']:
                for k in ks:notes[k].append('購入数は配送書の確定時点を採用（発注数量との差あり）')
            dom,dm=actual_fees(rr,'domestic',decimal(line['domestic']),purchased)
            opt,om=actual_fees(rr,'option',quote_option(line),purchased)
            for i,(r,k) in enumerate(zip(rr,ks)):
                if dm or om:notes[k].append('全額表示の購入費用は購入数量で按分し未出荷分を保留')
                accepted[k].append(dict(r,rate=o['rate'],domesticAdjusted=float(dom[i]),optionAdjusted=float(opt[i])))
        except ValueError as ex:
            for k in ks:errors[k].append(str(ex)+'：'+oid[1]+' / '+oid[2])
    used_docs={};byproduct={};product_contexts=defaultdict(set)
    for k,d in contexts.items():
        a,t=k;matches=[]
        for p in permits:
            for i in invoices:
                try:matches.append((p,i,reconcile(d,p,i)))
                except ValueError:pass
        unique={(p['sha256'],i['sha256']):(p,i,c) for p,i,c in matches}
        if len(unique)!=1:
            packet['sourceCandidates'].append(dict(name=a+' / '+t,kind='配送書',status='要確認',message='許可書・請求書が不足または複数'));continue
        p,i,c=next(iter(unique.values()))
        for h in (p['sha256'],i['sha256']):
            if h in used_docs:
                errors[k].append('輸入書類が別配送と重複');errors[used_docs[h]].append('輸入書類が別配送と重複')
            used_docs[h]=k
        doc=dict(account=a,tracking=t,verified=True,**{f:c[f] for f in ['international','duty','vat','localVat','agency','other','rakumartAgency']})
        packet['documents'].append(doc)
        doc['issues']=errors[k];doc['notes']=notes[k]
        if not p.get('date'):errors[k].append('輸入許可日未確認');continue
        if len(accepted[k])!=len(d['rows']):errors[k].append('一部の発注明細が未照合')
        groups=group_rows(sorted(accepted[k],key=lambda r:int(r['ordinal'])),master,errors[k],notes[k])
        for sku,ps,rows in groups:
            pk=(a,sku)
            # If different shipments legitimately have different pack quantities,
            # per-shipment basis is kept under a product variant key in the engine.
            if pk in byproduct and byproduct[pk]!=ps:
                errors[k].append('配送間で販売セット構成が異なります：'+sku)
                for previous in product_contexts[pk]:errors[previous].append('配送間で販売セット構成が異なります：'+sku)
                continue
            product_contexts[pk].add(k)
            if pk not in byproduct:
                byproduct[pk]=ps;packet['products'].append(dict(account=a,sku=sku,parts=[dict(sku=s,quantity=q) for s,q in ps]))
            for r,(part,q) in rows:
                oid=r['delivery']+':'+r['ordinal'];n=r['quantity']
                packet['orders'].append(dict(account=a,id=oid,sku=part,quantity=n,unitCny=r['unit'],domesticCny=r['domesticAdjusted'],optionCny=r['optionAdjusted'],agencyYen=0,rate=r['rate']))
                packet['shipments'].append(dict(account=a,id=oid,orderId=oid,tracking=t,date=p['date'],productSku=sku,saleGroup=sku,quantity=n,packQty=q))
        if len({r['ordinal'] for r in accepted[k]})!=len(accepted[k]):errors[k].append('配送行番号の重複')
        doc['notes'].append('輸入許可日を原価日付に使用・発注レートで元建費用を換算')
    return packet

def read_manifest(m,base,master_path):
    orders=[parse_order(base/e['path']) for e in m['orders']];deliveries=[parse_delivery(base/e['delivery']) for e in m['shipments']]
    stores={}
    for obj,e,k in [(o,e,'order') for o,e in zip(orders,m['orders'])]+[(d,e,'delivery') for d,e in zip(deliveries,m['shipments'])]:
        suffix=obj[k].rsplit('-',1)[1]
        if suffix in stores and stores[suffix]!=e['account']:raise ValueError('店舗対応が競合')
        stores[suffix]=e['account']
    return build(orders,deliveries,[parse_permit(base/e['permit']) for e in m['shipments']],[parse_invoice(base/e['invoice']) for e in m['shipments']],master_read(master_path),m.get('asOf'),stores)

if __name__=='__main__':
    manifest=Path(sys.argv[1]);print(json.dumps(read_manifest(json.loads(manifest.read_text()),manifest.parent,Path(sys.argv[2])),ensure_ascii=False,indent=2))
