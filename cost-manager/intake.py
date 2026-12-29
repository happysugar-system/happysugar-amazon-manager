"""Offline intake inspection for actual Rakumart Excel and logistics PDF sources.
No connection, no AI, no edits. Produces candidate JSON; never confirms a cost.
Run: python intake.py file1.xlsx file2.xls file3.pdf > candidates.json
"""
import csv, hashlib, io, json, re, sys, unicodedata, zipfile
from pathlib import Path

def norm(value):
    return unicodedata.normalize('NFKC',str(value or '')).strip()

def rows_from_file(path):
    suffix=path.suffix.lower()
    if suffix in ('.xlsx','.xls') and zipfile.is_zipfile(path):
        import openpyxl
        with path.open('rb') as fd:
            book=openpyxl.load_workbook(fd,read_only=True,data_only=True)
            try:
                for ws in book:
                    yield ws.title,list(ws.values)
            finally: book.close()
    elif suffix=='.xls':
        import xlrd
        book=xlrd.open_workbook(str(path),on_demand=True)
        try:
            for sh in book.sheets():
                yield sh.name,[sh.row_values(i) for i in range(sh.nrows)]
        finally: book.release_resources()
    elif suffix in ('.csv','.tsv'):
        raw=path.read_bytes()
        try: text=raw.decode('utf-8-sig')
        except UnicodeDecodeError: text=raw.decode('cp932')
        sep='\t' if suffix=='.tsv' else ','
        yield path.stem,list(csv.reader(io.StringIO(text),delimiter=sep))
    else: raise ValueError('対応外のファイル形式')

def inspect_table(rows):
    for i,row in enumerate(rows[:40]):
        h=[norm(c) for c in row]
        if 'NO' in h and 'ASIN' in h and '注文数量' in h:
            return {'kind':'発注明細','rowCount':sum(1 for r in rows[i+1:] if r and re.fullmatch(r'\d+',norm(r[0])))}
        if '注文番号' not in h: continue
        if '出荷数' in h and '商品番号' in h:
            kind='配送依頼書・出荷明細'
        elif '発注数量' in h or '購入数' in h:
            kind='発注明細'
        elif '配送キー' in h: kind='輸入原価集計'
        else: continue
        ix=h.index('注文番号')
        return {'kind':kind,'rowCount':sum(1 for r in rows[i+1:] if len(r)>ix and norm(r[ix]))}
    if rows and '配送キー' in [norm(x) for x in rows[0]]:
        return {'kind':'輸入原価集計','rowCount':sum(bool(r and norm(r[0])) for r in rows[1:])}
    return None

def inspect_file(path):
    raw=path.read_bytes()
    out={'name':path.name,'sha256':hashlib.sha256(raw).hexdigest(),'size':len(raw),'status':'要確認'}
    if path.suffix.lower()=='.pdf':
        import fitz
        with fitz.open(stream=raw,filetype='pdf') as doc:
            pages=[p.get_text() for p in doc]
        full=norm('\n'.join(pages))
        is_permit=bool(re.search(r'輸入許可|税科目|納税額合計',full))
        is_invoice=bool(re.search(r'請求書|請求金額|合計請求額',full))
        out.update(kind='輸入許可書・請求書' if is_permit and is_invoice else '輸入許可書' if is_permit else '請求書' if is_invoice else 'PDF',
                   message='文字抽出済み・税金と請求内訳の照合待ち' if full else '文字なし・OCR確認待ち',
                   pages=len(pages),textPages=sum(bool(p.strip()) for p in pages))
    else:
        tables=[t for _,rows in rows_from_file(path) if (t:=inspect_table(rows))]
        out.update(kind=tables[0]['kind'] if tables else '未分類',rowCount=sum(t['rowCount'] for t in tables),message='明細形式を確認・取引番号の照合待ち' if tables else '表のヘッダーを確認してください')
    return out

def inspect_paths(paths):
    results={}; errors=[]
    for path in paths:
        try:
            item=inspect_file(Path(path))
            if item['sha256'] not in results: results[item['sha256']]=item
        except Exception as e: errors.append({'name':Path(path).name,'status':'要確認','message':str(e)})
    return {'sourceCandidates':list(results.values())+errors}

if __name__=='__main__':
    print(json.dumps(inspect_paths(sys.argv[1:]),ensure_ascii=False,indent=2))
