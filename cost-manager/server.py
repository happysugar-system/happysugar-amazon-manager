"""Local-only cost intake server. Binds to loopback, never sends files to a cloud."""
from pathlib import Path
from tempfile import TemporaryDirectory
from datetime import date
import os
from fastapi import FastAPI, UploadFile, File, Form, Request, HTTPException
from fastapi.responses import JSONResponse, FileResponse
from evidence import parse_order,parse_delivery,parse_permit,parse_invoice
from normalize import build,master_read
from intake import inspect_file

HERE=Path(__file__).resolve().parent
app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
MAX_BYTES=20*1024*1024
MAX_TOTAL=150*1024*1024
@app.middleware('http')
async def local_only(req:Request,call_next):
    # DNS rebinding and cross-site POST do not gain access to local files.
    if req.headers.get('host','').split(':')[0] not in ('127.0.0.1','localhost'):
        return JSONResponse({'detail':'ローカル専用'},status_code=403)
    origin=req.headers.get('origin')
    if origin and origin not in ('http://'+req.headers['host'],):
        return JSONResponse({'detail':'別サイトからの呼び出しは禁止'},status_code=403)
    res=await call_next(req);res.headers['Cache-Control']='no-store';res.headers['X-Content-Type-Options']='nosniff';res.headers['Referrer-Policy']='no-referrer';return res

@app.get('/api/available')
def available():return {'localIntake':True}

async def save(upload,folder,i):
    suffix=Path(upload.filename or '').suffix.lower()
    if suffix not in ('.xlsx','.xls','.pdf','.csv','.tsv'):raise ValueError('対応外ファイル形式')
    p=folder/(str(i)+suffix);size=0
    with p.open('wb') as f:
        while data:=await upload.read(1024*1024):
            size+=len(data)
            if size>MAX_BYTES:raise ValueError('1ファイル20MBまで')
            f.write(data)
    return p,size

@app.post('/api/import')
async def intake(master:UploadFile=File(...),files:list[UploadFile]=File(...),as_of:str=Form(...)):
    try:date.fromisoformat(as_of)
    except ValueError:raise HTTPException(400,'日付が不正')
    if not 1<=len(files)<=150:raise HTTPException(400,'取込ファイル数は1～150件')
    orders=[];deliveries=[];permits=[];invoices=[];issues=[]
    with TemporaryDirectory(prefix='cost-intake-') as tmp:
        folder=Path(tmp)
        try:mp,total=await save(master,folder,'master');master_rows=master_read(mp)
        except Exception:raise HTTPException(400,'商品マスター形式を確認してください')
        seen=set()
        for i,f in enumerate(files):
            name=Path(f.filename or 'ファイル').name
            try:
                p,size=await save(f,folder,i);total+=size
                if total>MAX_TOTAL:raise HTTPException(413,'一括取り込みは150MBまで')
                if p.suffix=='.pdf':
                    # Exactly one successfully-read statement category is required.
                    found=[]
                    for fn,dest in ((parse_permit,permits),(parse_invoice,invoices)):
                        try:found.append((fn(p),dest))
                        except (ValueError,KeyError,StopIteration,IndexError):pass
                    if len(found)!=1:raise ValueError('PDF様式・追跡番号・金額欄を確認してください')
                    obj,dest=found[0]
                else:
                    typ=inspect_file(p)['kind']
                    if typ=='発注明細':obj,dest=parse_order(p),orders
                    elif typ=='配送依頼書・出荷明細':obj,dest=parse_delivery(p),deliveries
                    else:raise ValueError('発注明細・配送依頼書ではありません')
                if obj['sha256'] in seen:continue
                seen.add(obj['sha256']);dest.append(obj)
            except HTTPException:raise
            except Exception as exc:issues.append({'name':name,'kind':'原本','status':'要確認','message':str(exc) or 'ファイルを確認してください'})
        try:packet=build(orders,deliveries,permits,invoices,master_rows,as_of)
        except (ValueError,KeyError,IndexError,StopIteration) as exc:raise HTTPException(400,str(exc) or '原本データに不一致があります')
        packet['sourceCandidates'].extend(issues)
        return packet

@app.get('/')
def index():return FileResponse(HERE/'index.html')
@app.get('/{name}')
def asset(name:str):
    if name not in ('index.html','ui.mjs','model.mjs','demo.mjs'):raise HTTPException(404)
    return FileResponse(HERE/name,media_type='text/javascript' if name.endswith('.mjs') else 'text/html')
if __name__=='__main__':
    import uvicorn
    uvicorn.run(app,host='127.0.0.1',port=8765,log_level='warning')
