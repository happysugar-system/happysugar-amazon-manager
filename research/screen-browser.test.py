import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1280,'height':900})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:8765/research/?demo=1')
 page.locator('#app').wait_for(state='visible')
 page.evaluate("""async ()=>{
 const {initAuto}=await import('/research/auto.mjs');
 const now=new Date().toISOString(), settings={enabled:true,keywords:['収納'],min_price:900,max_price:3500,max_rank:100000,max_offers:10,max_weight_g:500,max_side_cm:35,require_dimensions:false,screen_cost:300,screen_fee_rate:16.5,screen_fba:500,screen_other:0,screen_max_results:1000,screen_max_offers:3,keepa_enabled:true};
 const p={asin:'B012345678',title:'検証候補',price:2000,offerCount:2,priority:80,keyword:'収納',packageWeightG:100,maxSideCm:20,market:{resultCount:100,maxBrandShare:.3,sampleSize:10,brandCount:7},ranks:[{kind:'displayGroup',rank:100,category:'ホーム'}],keepa:{lastUpdate:now,avgNewPrice90:1900,avgNewOffers90:2,amazonOffer:false,rankDrops30:20,rating:4.1,ratingCount:60,ratingDate:now}};
 const row={started_at:now,status:'complete',terms:['収納'],summary:{keepaStatus:'complete',keepaTokens:4},proposals:[p,{...p,asin:'B012345679',title:'条件外候補',price:900},{...p,asin:'B012345670',title:'未取得候補',keepa:null}]};
 const db={from(table){const chain={select(){return chain},eq(){return chain},order(){return chain},limit(){return chain},single(){return Promise.resolve({data:settings})},maybeSingle(){return Promise.resolve({data:row})}};return chain}};
 await initAuto({db,admin:true,run:fn=>fn(),use:r=>{document.body.dataset.selected=r.asin}});
 }""")
 assert '優先調査 1件' in page.locator('#screenCounts').inner_text()
 assert page.locator('#autoResults article').count()==2
 page.locator('#screenFilter').select_option('all')
 assert page.locator('#autoResults article').count()==3
 page.locator('#screenFilter').select_option('priority')
 assert page.locator('#autoResults article').count()==1
 page.get_by_role('button',name='リサーチ候補へ入力').click()
 assert page.locator('body').get_attribute('data-selected')=='B012345678'
 page.set_viewport_size({'width':390,'height':844})
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert not errors,errors
 print('PASS: supplemental screening, unknown data, full original proposals, candidate transfer, mobile')
 b.close()
