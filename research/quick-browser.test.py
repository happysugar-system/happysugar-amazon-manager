"""Browser regression with fake Supabase/market responses only; no live writes."""
import os
from playwright.sync_api import sync_playwright
MOCK = """
const records=[]; window.testCalls=[];window.testWrites=[];
export function createClient(){
 return {
 auth:{getSession:async()=>({data:{session:{user:{id:'test-user'}}}})},
 from(t){let payload=null,op='read',id=null;const c={
 select(){return c},eq(k,v){if(k==='id')id=v;return c},order(){return c},limit(){return c},
 range(){return Promise.resolve({data:t==='hs_research_candidates'?records:[]})},or(){return c},
 single:async()=>({data:null}),maybeSingle:async()=>{
 if(t==='staff_profiles')return {data:{display_name:'Mock User',active:true,role:'admin'}};
 if(t==='hs_research_candidates'&&op!=='read'){window.testWrites.push(payload);const r={...payload,id:id||'test-id',owner_id:'test-user',status:'draft',updated_at:new Date().toISOString()};records.splice(0,records.length,r);return {data:r}}
 return {data:null}},insert(p){payload=p;op='insert';return c},update(p){payload=p;op='update';return c}};return c},
 functions:{invoke:async(name,{body:b})=>{
 if(name!=='hs-research-amazon')throw Error('unexpected non-market call');
 window.testCalls.push(b);const fetchedAt=new Date().toISOString();
 if(b.kind==='item')return {data:{cached:true,fetchedAt,items:[{asin:b.query,title:'Mock competitor',ranks:[{kind:'displayGroup',rank:123}]}]}};
 if(b.kind==='offers')return {data:{cached:true,fetchedAt,asin:b.query,lowestNewLanded:b.query==='B012345679'?null:1680,offerCount:2}};
 if(b.kind==='fees')return {data:{cached:true,fetchedAt,asin:b.query,price:b.price,referralFee:208,fbaFee:318,otherFee:0,feeRate:208/b.price*100,source:'Amazon SP-API',totalFees:526}};
 throw Error('unexpected market operation');
 }}};
}
"""
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
 page.route('https://cdn.jsdelivr.net/**',lambda r:r.fulfill(status=200,content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body=MOCK))
 page.goto('http://127.0.0.1:8765/research/')
 page.locator('#app').wait_for(state='visible')
 assert page.locator('#detailEntry').is_hidden()
 assert page.locator('#quickEntry').is_visible()
 page.locator('#f_asin').fill('https://www.amazon.co.jp/dp/B012345678')
 page.locator('#quickUnit').fill('3.5')
 page.locator('#quickQuantity').fill('4')
 assert '420円' in page.locator('#quickCost').inner_text()
 page.locator('#quickCalculate').click()
 page.locator('#busy').wait_for(state='hidden')
 assert '43.7%' in page.locator('#calc').inner_text(),page.locator('#message').inner_text()
 assert page.locator('#profitCost').inner_text()=='−420円'
 assert page.locator('#profitFee').inner_text()=='−208円'
 assert page.locator('#profitFba').inner_text()=='−318円'
 assert page.locator('#profitGross').inner_text()=='734円'
 assert [c['kind'] for c in page.evaluate('testCalls')]==['item','offers','fees']
 page.locator('#quickRedo').click()
 assert page.locator('#f_asin').input_value()=='B012345678'
 assert page.locator('#quickUnit').input_value()=='3.5'
 assert page.locator('#quickQuantity').input_value()=='4'
 assert page.locator('#f_asin').evaluate('(el)=>document.activeElement===el')
 assert len(page.evaluate('testCalls'))==3
 page.locator('#quickUnit').fill('4')
 assert '40.1%' in page.locator('#calc').inner_text()
 page.locator('#quickCalculate').click();page.locator('#busy').wait_for(state='hidden')
 assert len(page.evaluate('testCalls'))==3
 page.locator('#f_price').fill('1700')
 assert '未計算' in page.locator('#calc').inner_text()
 page.locator('#quickCalculate').click();page.locator('#busy').wait_for(state='hidden')
 assert len(page.evaluate('testCalls'))==4 and page.evaluate('testCalls.at(-1).price')==1700
 page.locator('#quickNext').click()
 assert page.locator('#detailEntry').is_visible() and page.locator('#quickEntry').is_hidden()
 assert page.locator('#f_title').input_value()=='Mock competitor'
 assert page.locator('[data-part=quantity]').input_value()=='4'
 assert page.locator('[data-part=unit_yuan]').input_value()=='4'
 assert page.locator('#productType').input_value()=='set'
 assert page.locator('#f_cost').input_value()=='480'
 assert page.locator('#f_price').input_value()=='1700'
 assert page.locator('#detailFeeTotal').inner_text()=='526円'
 page.locator('#productType').select_option('variation')
 assert page.locator('#variationInfo').is_visible() and page.locator('#addComponent').is_hidden()
 page.locator('#productType').select_option('set')
 assert page.locator('#addComponent').is_visible()
 assert page.evaluate('testWrites.length')==0
 page.locator('[data-part=supplier_url]').fill('https://detail.1688.com/offer/123.html')
 page.locator('#safetyCheck').select_option('checked')
 page.locator('#save').click();page.locator('#busy').wait_for(state='hidden')
 assert page.evaluate('testWrites.length')==1
 assert page.evaluate('testWrites[0].research_details.fee_quote.price')==1700
 assert page.locator('#submitDirect').is_enabled()
 page.locator('#f_notes').fill('mock notes')
 assert page.locator('#submitDirect').is_enabled() # edits are saved automatically on formal submit
 page.locator('#new').click()
 page.locator('#f_asin').fill('B012345679')
 page.locator('#quickUnit').fill('3')
 page.locator('#quickCalculate').click();page.locator('#busy').wait_for(state='hidden')
 assert '販売予定価格を入力' in page.locator('#message').inner_text()
 assert '未計算' in page.locator('#calc').inner_text()
 page.locator('#f_price').fill('1600')
 page.locator('#quickCalculate').click();page.locator('#busy').wait_for(state='hidden')
 assert '目標35%達成' in page.locator('#calc').inner_text()
 page.locator('#f_asin').fill('B012345680')
 assert page.locator('#f_price').input_value()=='' and '未計算' in page.locator('#calc').inner_text()
 page.locator('#quickNew').click()
 assert page.locator('#f_asin').input_value()==''
 assert page.locator('#quickUnit').input_value()==''
 assert page.locator('#quickQuantity').input_value()=='1'
 assert page.locator('#f_price').input_value()==''
 assert page.locator('#calcBody').is_hidden()
 assert page.evaluate('testWrites.length')==1
 page.locator('#quickType').select_option('set')
 page.locator('#quickUnit').fill('3.5')
 page.locator('#quickQuantity').fill('2')
 page.locator('#quickAddPart').click()
 assert '未計算' in page.locator('#quickCost').inner_text()
 extra=page.locator('#quickExtraParts .quick-part')
 extra.get_by_label('仕入単価（元）').fill('1.2')
 extra.get_by_label('構成数量（個）').fill('3')
 assert '318円' in page.locator('#quickCost').inner_text()
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.locator('#f_asin').fill('B012345678')
 page.locator('#quickCalculate').click();page.locator('#busy').wait_for(state='hidden')
 assert page.locator('#profitCost').inner_text()=='−318円'
 page.locator('#quickNext').click()
 assert page.locator('#productType').input_value()=='set'
 assert page.locator('[data-part=unit_yuan]').nth(1).input_value()=='1.2'
 assert page.locator('[data-part=quantity]').nth(1).input_value()=='3'
 assert page.locator('#f_cost').input_value()=='318'
 page.locator('#new').click()
 page.locator('#quickType').select_option('variation')
 page.locator('#quickUnit').fill('4')
 page.locator('#quickQuantity').fill('2')
 assert page.locator('#quickAddPart').is_hidden()
 page.locator('#quickNext').click()
 assert page.locator('#productType').input_value()=='variation'
 assert page.locator('#variationInfo').is_visible()
 assert page.locator('#f_cost').input_value()=='240'
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert not errors,errors
 print('PASS quick step, mock API 3 calls, no re-fetch on cost edit, price re-quote, details, mock save, dirty lock, missing price, ASIN invalidation, phone width, no errors')
 b.close()
