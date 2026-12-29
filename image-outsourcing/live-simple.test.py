from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).resolve().parent
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
people=[dict(name='テスト画像外注',type='画像作成',state='稼働中',loaded=True,total=5,remaining=0,review=0,verified=True,ready=True,book='testbook',room='123456'),dict(name='テスト編集',type='画像編集',state='稼働中',loaded=True,total=1,remaining=1,review=0,verified=True,ready=False,book='editbook',room='987654')]
def job(queue,title):
 return dict(title=title,sku='HS-TEST-01',store='HAPPYSUGAR',work='画像作成',worker='テスト画像外注' if queue!='unassigned' else '',sourceBook='testbook',queue=queue,status=queue,canResolve=queue in ('review','revision'),jobKey='fixture-key',jan='1234567890123',competitorUrl='https://www.amazon.co.jp/dp/B000000001',competitorAsin='B000000001',folder='https://drive.google.com/drive/folders/testfolder',due='2026-12-30',additionalSuppliers=[])
jobs=[job('review','テスト商品：納品確認'),job('unassigned','テスト商品：未配布'),job('working','テスト商品：作業中'),job('revision','テスト商品：修正中'),job('history','テスト商品：登録済み')]
fixture=dict(people=people,queueCounts=dict(review=1,unassigned=1,working=1,revision=1,history=1,send=0,attention=0),incomplete=[],conflictCount=0,conflicts=[],distribution=dict(image='https://docs.google.com/spreadsheets/d/testbook/edit'),createdAt='2026-12-29T03:00:00Z')
stub='''export function createClient(){return {auth:{getUser:async()=>({data:{user:{id:'mock'}}}),onAuthStateChange:()=>{}},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{active:true,role:'admin',display_name:'fixture'}})})})}),functions:{invoke:async(name,{body})=>{const r=await fetch('/mock',{method:'POST',body:JSON.stringify(body)});return {data:await r.json()}}}}}'''
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1280,'height':900})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://cdn.jsdelivr.net/**',lambda route:route.fulfill(status=200,content_type='application/javascript',headers={'Access-Control-Allow-Origin':'*'},body=stub))
 def mock(route):
  body=route.request.post_data_json
  if body['mode']=='jobs':
   q=body['queue']; selected=[j for j in jobs if j['queue'] in (['review','unassigned','revision'] if q=='today' else [q])]
   out={**fixture,'jobs':selected,'count':len(selected)}
  elif body['mode']=='fees':out=dict(total=12000,paid=10000,unpaid=2000,other=0,unset=0,warnings=[],rows=[dict(worker='テスト画像外注',store='HAPPYSUGAR',sku='HS-TEST-01',type='画像作成',amount=12000,pay='未払')],createdAt=fixture['createdAt'])
  elif body['mode']=='revision_list':out=dict(requests=[dict(id='mock',title='修正テスト',status='requested',store='HAPPYSUGAR',sku='HS-TEST-01',target_type='画像編集',target_name='テスト編集',instructions=[dict(slot='MAIN',change='修正')]),dict(id='done',title='完了テスト',status='closed',store='HAPPYSUGAR',sku='HS-TEST-01',target_type='画像編集',target_name='テスト編集',instructions=[])])
  elif body['mode']=='staff_complete':
   assert body['jobKey']=='fixture-key'
   next(j for j in jobs if j['queue']=='review')['queue']='history'
   out=dict(completed=True)
  elif body['mode']=='staff_handoff':
   assert body['targetName']=='テスト編集' and body['instructions'][0]['change']=='修正する'
   next(j for j in jobs if j['queue']=='revision')['queue']='history'
   out=dict(completed=True,id='mock',token='f'*64,targetType='画像編集',targetName='テスト編集',notification='sent')
  else:out=dict(tasks=[])
  route.fulfill(json=out)
 page.route('**/mock',mock)
 page.goto(base+'/live.html')
 page.get_by_text('テスト商品：納品確認',exact=True).wait_for()
 assert page.locator('#tabs button').count()==5
 assert page.locator('.job-row').count()==3
 assert not page.get_by_text('テスト商品：登録済み',exact=True).is_visible()
 assert page.get_by_role('link',name='納品画像を確認').is_visible()
 page.locator('.job-row').first.get_by_role('button',name='修正依頼').click()
 assert page.get_by_role('dialog').is_visible()
 page.get_by_role('button',name='閉じる',exact=True).click()
 page.locator('[data-queue=unassigned]').click()
 page.get_by_text('テスト商品：未配布',exact=True).wait_for()
 assert page.locator('.job-row').count()==1
 assert page.get_by_role('link',name='外注へ配布').is_visible()
 page.locator('#tabs [data-tab=workers]').click()
 page.get_by_text('次の配布候補',exact=True).wait_for()
 assert page.get_by_role('link',name='次の案件を配布').is_visible()
 page.locator('#tabs [data-tab=requests]').click()
 page.get_by_text('修正テスト',exact=True).wait_for()
 assert not page.get_by_text('完了テスト',exact=True).is_visible()
 page.locator('#result select').select_option('history')
 page.get_by_text('完了テスト',exact=True).wait_for()
 page.locator('#tabs [data-tab=fees]').click()
 page.get_by_text('￥12,000',exact=True).first.wait_for()
 page.locator('#tabs [data-tab=history]').click()
 page.get_by_text('テスト商品：登録済み',exact=True).wait_for()
 page.locator('#tabs [data-tab=today]').click()
 page.get_by_text('テスト商品：納品確認',exact=True).wait_for()
 page.on('dialog',lambda d:d.accept())
 page.get_by_text('テスト商品：納品確認',exact=True).locator('xpath=ancestor::article').get_by_role('button',name='確認OK（完了）').click()
 page.get_by_text('テスト商品：納品確認',exact=True).wait_for(state='hidden')
 page.get_by_text('テスト商品：修正中',exact=True).locator('xpath=ancestor::article').get_by_role('button',name='編集外注へ渡す').click()
 page.get_by_role('dialog').locator('.req-change').fill('修正する')
 page.get_by_role('button',name='編集依頼を送信').click()
 page.get_by_text('Chatworkに通知しました。画像制作は完了です。',exact=True).wait_for()
 page.get_by_role('button',name='閉じる',exact=True).click()
 page.get_by_text('テスト商品：修正中',exact=True).wait_for(state='hidden')
 page.locator('#tabs [data-tab=history]').click()
 page.get_by_text('テスト商品：納品確認',exact=True).wait_for()
 page.get_by_text('テスト商品：修正中',exact=True).wait_for()
 page.screenshot(path='/tmp/hs-simple-desktop.png',full_page=True)
 page.set_viewport_size({'width':390,'height':844})
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.screenshot(path='/tmp/hs-simple-mobile.png',full_page=True)
 assert not errors,errors
 browser.close()
server.shutdown()
print('Staff UI: desktop/mobile, all 5 tabs, filters, history and revision form passed')
