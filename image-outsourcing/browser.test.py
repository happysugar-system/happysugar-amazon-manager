from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1280,'height':900})
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('dialog',lambda d:d.accept())
  base=f'http://127.0.0.1:{server.server_port}'
  page.goto(base+'/index.html')
  page.get_by_text('透明バルーンスティック 100本セット',exact=True).first.click()
  page.locator('#detail').get_by_label('担当者').select_option('外注テストA')
  page.get_by_role('button',name='配布する').click()
  assert '保存しました' in page.locator('#message').inner_text()
  page.get_by_role('link',name='外注用').click()
  assert page.locator('#jobs .item').count()==2
  assert 'ドロッパー' not in page.locator('#jobs').inner_text()
  page.get_by_text('透明バルーンスティック 100本セット',exact=True).first.click()
  page.get_by_label('商品タイトル',exact=True).fill('試作商品')
  page.get_by_label('5行ボレット（1行ずつ）').fill('1\n2\n3\n4\n5')
  page.get_by_label('商品説明',exact=True).fill('試作説明')
  for checkbox in page.locator('.slots input').all(): checkbox.check()
  page.get_by_role('button',name='納品完了').click()
  assert '納品完了' in page.locator('#message').inner_text()
  page.get_by_role('link',name='スタッフ用').click()
  page.get_by_label('修正指示（差し戻す場合）').fill('数量再確認')
  page.get_by_role('button',name='修正依頼').click()
  page.get_by_role('link',name='外注用').click()
  assert page.get_by_text('数量再確認',exact=True).is_visible()
  page.get_by_role('button',name='納品完了').click()
  page.get_by_role('link',name='スタッフ用').click()
  for checkbox in page.locator('#detail .tick input').all(): checkbox.check()
  page.get_by_role('button',name='承認する').click()
  assert page.get_by_text('承認済み（デモ）。本番のAmazon登録への送信は行いません。',exact=True).is_visible()
  page.set_viewport_size({'width':390,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  assert not errors, errors
  browser.close()
 print('Browser workflow passed (desktop and mobile)')
finally: server.shutdown()
