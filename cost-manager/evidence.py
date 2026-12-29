"""Deterministic original-document readers. Never changes originals or marks records confirmed.
All amounts are read from explicit labels; unsupported formats fail closed.
"""
from decimal import Decimal
from pathlib import Path
import re, subprocess, unicodedata, hashlib
from datetime import date
from intake import rows_from_file
def norm(v):
    return unicodedata.normalize('NFKC',str(v if v is not None else '')).strip()
def decimal(v):
    s=norm(v).replace(',','').replace('¥','').replace('円','').replace('元','')
    if not re.fullmatch(r'\d+(?:\.\d+)?',s): raise ValueError('金額・数量未確認')
    return Decimal(s)
def val(v): return float(decimal(v))
def signature(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def field(rows,label):
    hits=[r[i+1] for r in rows for i,v in enumerate(r[:-1]) if norm(v).rstrip(':')==label and norm(r[i+1])]
    if len(set(map(norm,hits)))!=1:raise ValueError(label+'未確認・複数')
    return hits[0]
def ident(v):return norm(v).replace('-','').upper()
def parse_delivery(path):
    ws=list(rows_from_file(Path(path)));rows=next(r for _,r in ws if any('配送依頼書レート' in list(x) for x in r[:3]))
    header=next(i for i,r in enumerate(rows[:10]) if '注文番号' in r and '出荷数' in r)
    h=[norm(x) for x in rows[header]]
    p=next(re.search(r'P\d{16}-\d+',norm(v)).group(0) for row in rows[:header] for v in row if re.search(r'P\d{16}-\d+',norm(v)))
    def ix(n): return h.index(n)
    ds=[]
    for row in rows[header+1:]:
        if norm(row[0])!=p:continue
        ds.append(dict(ordinal=norm(row[ix('配送依頼書NO')]),attribute=norm(row[ix('商品情報')]),label=norm(row[ix('ラベル番号')]),options=norm(row[ix('オプション')]),order=norm(row[ix('注文番号')]),line=norm(row[ix('商品番号')]),asin=norm(row[ix('商品コード')]),purchased=val(row[ix('購入数')]),quantity=val(row[ix('出荷数')]),unit=val(row[ix('単価(元)')]),domestic=val(row[ix('国内運賃(元)')]),option=val(row[ix('オプション費用')]),remark=norm(row[ix('箱詰め備考')])))
    if not ds:raise ValueError('配送明細なし')
    # The summary table specifies tracking IDs per carton. Multiple distinct IDs cannot share one total without further evidence.
    track_headers=[(i,r.index('追跡番号')) for i,r in enumerate(rows) if '追跡番号' in r]
    if len(track_headers)!=1:raise ValueError('追跡番号欄が不明')
    ti,tj=track_headers[0]
    candidates={norm(row[tj]) for row in rows[ti+1:] if re.fullmatch(r'(?:RW\d{9,}|HDRAKU\d+|\d{11})',norm(row[tj]))}
    if len(candidates)!=1:raise ValueError('追跡番号が一意ではありません')
    rate_row=next(i for i,row in enumerate(rows[:header]) if '配送依頼書レート' in row)
    rate=val(rows[rate_row+1][rows[rate_row].index('配送依頼書レート')])
    shipqty=val(rows[rate_row+1][rows[rate_row].index('合計出荷数')])
    if sum(r['quantity'] for r in ds)!=shipqty:raise ValueError('出荷数合計不一致')
    # The explicitly settled line amounts must conserve every header total.
    for label,actual in [('合計運賃(元)',sum(decimal(r['domestic']) for r in ds)),('合計商品代金(元)',sum(decimal(r['quantity'])*decimal(r['unit']) for r in ds)),('合計オプション費用(元)',sum(decimal(r['option']) for r in ds))]:
        headers=[norm(v) for v in rows[rate_row]]
        if label not in headers:raise ValueError(label+'未確認')
        if abs(decimal(rows[rate_row+1][headers.index(label)])-actual)>Decimal('0.01'):raise ValueError(label+'合計不一致')
    return dict(kind='delivery',sha256=signature(path),delivery=p,tracking=next(iter(candidates)),rate=rate,international=val(field(rows,'国際運賃(円)')),agency=val(field(rows,'代行手数料(円)')),other=val(field(rows,'その他(円)')),rows=ds)
def parse_order(path):
    rows=list(rows_from_file(Path(path)))[0][1]
    head=next(i for i,row in enumerate(rows[:15]) if 'NO' in row and 'ASIN' in row and '注文数量' in row)
    h=[norm(v) for v in rows[head]]
    order=next(re.search(r'(?:AM)?\d{16}-\d+',norm(v)).group(0) for row in rows[:head] for v in row if '注文番号' in norm(v) and re.search(r'(?:AM)?\d{16}-\d+',norm(v)))
    fx=norm(field(rows,'レート'))
    m=re.fullmatch(r'1元\s*=\s*(\d+(?:\.\d+)?)円',fx)
    if not m:raise ValueError('発注レート不明')
    rr=[]
    for row in rows[head+1:]:
        no=norm(row[h.index('NO')])
        if not re.fullmatch(r'\d+',no):continue
        rr.append(dict(line=no,attribute=norm(row[h.index('商品属性')]),label=norm(row[h.index('FBA(FNSKU)')]),asin=norm(row[h.index('ASIN')]),quantity=val(row[h.index('注文数量')]),unit=val(row[h.index('单价(元)')]),domestic=val(row[h.index('国内送料(元)')]),options=norm(row[h.index('オプション')]),remark=norm(row[h.index('備考欄')])))
    if not rr:raise ValueError('発注明細なし')
    return dict(kind='order',sha256=signature(path),order=order,rate=float(m.group(1)),orderAgency=val(field(rows,'手数料')),optionTotal=val(field(rows,'オプション費用')),rows=rr)
def pdf_layout(path):
    p=subprocess.run(['pdftotext','-layout',str(path),'-'],capture_output=True,text=True,check=True,timeout=30)
    if not p.stdout.strip():raise ValueError('OCR必要')
    return unicodedata.normalize('NFKC',p.stdout)
def one(text,pattern,label):
    x=re.findall(pattern,text,re.M)
    if len(set(x))!=1:raise ValueError(label+'不明・複数')
    return int(x[0].replace(',',''))
M=r'[\\¥]\s*([\d,]+)'
def refs(t):
    raw=set(re.findall(r'(?:HDRAKU\d+|RW\d{9,}|JBX1TW\d+)(?![0-9])',t))
    raw|={x.replace('-','') for x in re.findall(r'(?<!\d)\d{3}-\d{8}(?!\d)',t)}
    raw|=set(re.findall(r'^\s*\d{1,2}/\d{1,2}\s+(\d{11})\s+[A-Z]{5}\s+[A-Z]{5}',t,re.M))
    return sorted(raw)
def parse_permit(path):
    t=pdf_layout(path)
    tax=one(t,r'^\s*D\s+関税\s+'+M,'関税')
    vat=one(t,r'^\s*F\s+消費税\s+'+M,'消費税')
    local=one(t,r'^\s*A\s+地方消費税\s+'+M,'地方消費税')
    total=one(t,r'納税額合計\s+'+M,'納税額合計')
    if tax+vat+local!=total:raise ValueError('許可書の税額合計不一致')
    r=refs(t)
    if not r:raise ValueError('許可書の配送キー不明')
    dates=set(re.findall(r'輸入許可日\s+(\d{4}/\d{2}/\d{2})',t));permit_date=None
    if len(dates)==1:permit_date=date.fromisoformat(next(iter(dates)).replace('/','-')).isoformat()
    return dict(date=permit_date,kind='permit',sha256=signature(path),keys=r,duty=tax,vat=vat,localVat=local,totalTax=total)
def parse_invoice(path):
    t=pdf_layout(path);r=refs(t);tax=0;freight=0
    if '海源物流' in t:
        total=one(t,r'合計金額\s*:\s*'+M,'請求合計')
        tax=sum(one(t,pat+M,lab) for lab,pat in [('関税',r'(?<!入)関税\s*:\s*'),('消費税',r'(?<!地方)消費税\s*:\s*'),('地方消費税',r'地方消費税\s*:\s*')])
        freight=one(t,r'国際送料\s+'+M,'請求国際送料')
        agency=total-tax-freight
        carrier='海源物流'
    elif 'TWOWIN INTERNATIONAL' in t or 'TW国際物流' in t:
        total=one(t,r'合計請求額\s+'+M,'請求合計')
        fee=one(t,r'通関料\s+\d+\s+件\s+'+M,'通関料')
        fee_tax=one(t,r'10%消費税\s+'+M,'手数料消費税')
        if total!=fee+fee_tax:raise ValueError('TW請求明細に未分類費用')
        agency=total;carrier='TW'
    elif '輸入消費税' in t and '立替納税手数料' in t:
        total=one(t,r'請\s*求\s*金\s*額\s+'+M,'請求合計')
        tax=one(t,r'^.*?\bR\s+輸入消費税\s+([\d,]+)\s+不','立替税')
        fee=one(t,r'^.*?\bR\s+立替納税手数料\s+([\d,]+)\s+課','立替手数料')
        fee_tax=one(t,r'消費税額\s+'+M,'手数料消費税')
        agency=fee+fee_tax;carrier='航空便'
        if total!=tax+agency:raise ValueError('航空便請求合計不一致')
    else:raise ValueError('請求書様式未対応')
    if agency<0 or not r:raise ValueError('請求金額または配送キー不明')
    return dict(kind='invoice',sha256=signature(path),keys=r,carrier=carrier,total=total,taxAlready=tax,agency=agency,freight=freight)
def reconcile(delivery,permit,invoice):
    track=ident(delivery['tracking']);p={ident(x) for x in permit['keys']};i={ident(x) for x in invoice['keys']}
    # TW permit uses B/L while shipment uses RW. Invoice must contain both keys.
    if track not in i or not (p&i):raise ValueError('配送番号/許可書/請求書が未照合')
    carrier=invoice['carrier']
    if carrier=='TW':
        if len(i)!=2 or len(p)!=1 or not track.startswith('RW') or not next(iter(p)).startswith('JBX1TW'):raise ValueError('TW配送キーが一意ではありません')
    elif carrier=='海源物流':
        if i!={track} or p!={track}:raise ValueError('海源物流配送キーが一意ではありません')
    elif carrier=='航空便':
        if i!={track} or track not in p or len(p)>2:raise ValueError('航空便配送キーが一意ではありません')
    else:raise ValueError('物流会社未確認')
    if invoice['taxAlready'] not in (0,permit['totalTax']):raise ValueError('立替税額と許可税額が不一致')
    if invoice['freight']!=0:raise ValueError('請求国際送料の重複有無を要確認')
    return dict(tracking=delivery['tracking'],international=delivery['international'],duty=permit['duty'],vat=permit['vat'],localVat=permit['localVat'],agency=invoice['agency'],other=delivery['other'],rakumartAgency=delivery['agency'],sourceHashes=[delivery['sha256'],permit['sha256'],invoice['sha256']])
