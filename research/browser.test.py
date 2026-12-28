import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1280,'height':900})
 errors=[]; page.on('pageerror', lambda e: errors.append(str(e)))
 page.on('dialog',lambda d:d.accept())
 page.goto('http://127.0.0.1:8765/research/?demo=1')
 page.locator('#app').wait_for(state='visible')
 page.get_by_role('button',name='詳細・編集').click()
 for k,v in {'title':'テスト候補','asin':'B012345678','price':'1000','cost':'300','fee_rate':'15','fba':'200','ad_rate':'10','other':'0'}.items():page.locator('#f_'+k).fill(v)
 assert '35.0%' in page.locator('#calc').inner_text()
 page.locator('#new').click()
 page.get_by_role('button',name='詳細・編集').click()
 page.get_by_role('button',name='承認申請').click()
 page.get_by_role('button',name='仕入れ承認',exact=True).click()
 page.locator('#message').wait_for()
 assert page.locator('#f_title').is_disabled()
 assert '仕入れ承認済み' in page.locator('#list').inner_text()
 page.set_viewport_size({'width':390,'height':844})
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert not errors,errors
 print('PASS: desktop input, gross margin, save, submit, approve, locked approved record, mobile width, no JS errors')
 b.close()
