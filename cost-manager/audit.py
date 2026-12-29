"""Read-only batch evidence reconciliation. No writes to any service.
Manifest lists explicitly verified account/source paths. A legacy sheet row is
secondary evidence, never promoted to an original. A comparison is not approval.
Output is a JSON packet viewable on the existing document intake screen.
"""
from collections import Counter, defaultdict
from pathlib import Path
from decimal import Decimal
import json,sys
from evidence import parse_delivery,parse_order,parse_permit,parse_invoice,reconcile
ACCOUNTS={'HAPPYSUGAR','Akaaka','SunnyGlow'}
def key(account,order,line):return (account,str(order),str(line))
def money(v):return Decimal(str(v))
def inspect_case(account,delivery,permit,invoice,order_index,legacy_index):
    costs=reconcile(delivery,permit,invoice)
    issues=[];counts=Counter();seen=set()
    for row in delivery['rows']:
        k=key(account,row['order'],row['line'])
        if k in seen:issues.append('配送内に同じ注文・商品番号が複数');counts['duplicate']+=1;continue
        seen.add(k)
        originals=order_index.get(k,[])
        legacy=legacy_index.get(k,[])
        if len(originals)>1:
            issues.append('発注明細原本が重複・競合');counts['conflict']+=1;continue
        if originals:
            src=originals[0];counts['original']+=1
        elif len(legacy)==1:
            src=legacy[0];counts['legacyOnly']+=1
            issues.append('発注明細のExcel原本未取得')
        elif legacy:
            issues.append('旧発注明細が重複・競合');counts['conflict']+=1;continue
        else:
            issues.append('発注明細が見つからない');counts['missing']+=1;continue
        if not row['asin'] and not src['asin']:
            issues.append('ASINなしの同枠商品など：セット構成との紐付けが必要');counts['asinMissing']+=1
        elif not row['asin'] or not src['asin'] or src['asin']!=row['asin']:
            issues.append('発注明細と配送明細のASIN不一致');counts['asinMismatch']+=1
        if money(src['unit'])!=money(row['unit']):
            issues.append('発注単価と配送単価が不一致');counts['unitMismatch']+=1
        if money(src['quantity'])!=money(row['purchased']):
            issues.append('発注数量と配送書購入数が不一致・分割/変更の確認が必要');counts['quantityMismatch']+=1
        if money(row['quantity'])>money(row['purchased']):
            issues.append('出荷数が配送書購入数を超過');counts['quantityOver']+=1
    counts['rows']=len(delivery['rows'])
    # This stage verifies sources/taxes, never product composition or all historical split lots.
    issues.append('商品マスター構成・分割出荷全履歴・金額配賦の確定前')
    return dict(account=account,tracking=delivery['tracking'],costs=costs,counts=dict(counts),status='要確認',issues=list(dict.fromkeys(issues)))
def run(manifest,base=Path('.')):
    originals=defaultdict(list);legacy=defaultdict(list);hashes=set();results=[];seen_tracking=set()
    for entry in manifest.get('orders',[]):
        a=entry['account']
        if a not in ACCOUNTS:raise ValueError('店舗未確認')
        o=parse_order(base/entry['path'])
        ident=(a,o['sha256'])
        if ident in hashes:continue
        hashes.add(ident)
        for r in o['rows']: originals[key(a,o['order'],r['line'])].append(r)
    for r in manifest.get('legacyOrders',[]):
        if r['account'] not in ACCOUNTS:raise ValueError('店舗未確認')
        legacy[key(r['account'],r['order'],r['line'])].append(r)
    for a in manifest['shipments']:
        acct=a['account']
        if acct not in ACCOUNTS:raise ValueError('店舗未確認')
        try:
            d=parse_delivery(base/a['delivery']);p=parse_permit(base/a['permit']);i=parse_invoice(base/a['invoice'])
            k=(acct,d['tracking'])
            if k in seen_tracking:raise ValueError('配送番号重複')
            seen_tracking.add(k)
            results.append(inspect_case(acct,d,p,i,originals,legacy))
        except (ValueError,KeyError,StopIteration,IndexError,OSError) as e:
            results.append(dict(account=acct,tracking='未確認',counts={},status='要確認',issues=[str(e) or '帳票様式を確認してください']))
    candidates=[]
    for r in results:
        counts=r['counts'];costs=r.get('costs')
        summary=f"配送{counts.get('rows',0)}行 / 発注原本{counts.get('original',0)}行 / 旧明細のみ{counts.get('legacyOnly',0)}行"
        if costs:
            summary+=f" / 国際送料{costs['international']:,.0f}円・輸入税{costs['duty']+costs['vat']+costs['localVat']:,.0f}円・物流手数料{costs['agency']:,.0f}円"
        candidates.append(dict(name=r['account']+' / '+r['tracking'],kind='原本照合',status=r['status'],message=summary+'｜'+'・'.join(r['issues'])))
    return dict(sourceCandidates=candidates,audit=results)
if __name__=='__main__':
    p=Path(sys.argv[1]);print(json.dumps(run(json.loads(p.read_text()),p.parent),ensure_ascii=False,indent=2))
