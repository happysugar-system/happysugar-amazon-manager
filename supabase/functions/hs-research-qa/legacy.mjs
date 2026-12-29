// Isolated snapshot of the supplied legacy GAS (2026-12-28). No real IDs, secrets, or network access.
export function legacyRuntime({SpreadsheetApp,LockService,Logger,Utilities,Session,DriveApp}){
const SUBMASTER_ID='QA_MAIN',PRODUCT_MASTER_SUBMASTER_ID='QA_MASTER',FBA_SUBMASTER_ID='QA_FBA',NEWPROD_SUBMASTER_ID='QA_NEW',SUPPLIER_SUBMASTER_ID='QA_SUP',SUPPORT_WORK_BOOK_ID='QA_SUPPORT',IMG_FOLDER_ROOT_ID='QA_FOLDER',IMG_BATCH_CONFIG={WAITING_BOOK_ID:'QA_IMAGE',WAITING_SHEET_NAME:'画像生成作業マスター'};
const SHEETS = {
                                  MASTER   : '商品マスター',
                                  NEWPROD  : '新商品管理',
                                  SET      : 'セット情報',
                                  VAR      : 'バリエーション情報',
                                  SUP      : '仕入先リンク',
                                  SUP_LOG  : '仕入先リンク_LOG', 
                                  SKU_SEQ  : 'SKU連番',
                                  JAN      : 'JAN台帳',
                                  END      : '終売管理',
                                  SEASON   : 'シーズン管理',
                                  FBM      : '自己配送管理',
                                  NOTE     : '運用メモ管理',
                                  ASINLOG  : 'ASIN登録',
                                  STOP     : '仕入れ停止管理'      // ★追加
                                };
const MASTER_HEADER = [
                                  '親ASIN','ASIN','SKU（Amazon）',
                                  'タイトル','商品価格','セール価格','ステータス','JAN','OurSKU',
                                  '構成SKU','構成数量','資材SKU','バリエーションSKU',
                                  '仕入先名','仕入先URL','色','サイズ','バリエーション',
                                  '備考','アカウント','登録日'
                                ];
const SUP_HEADER = [
                                  'OurSKU','ASIN','資材SKU','仕入先','仕入先URL','色','サイズ','状態','登録日','最終更新日','メモ'
                                ];
const NEWPROD_HEADER = [
                                  '登録日','商品名（仮）','ブランド','カテゴリ','SKU','JAN','ASIN',
                                  '仕入先URL','色','サイズ','ステータス','状態発生日','提出者','アカウント',
                                  'テスト開始日','経過日数','初回投入数','初回価格','現在価格','競合価格',
                                  '7日クリック','7日注文','7日CVR','7日広告費',
                                  'フェーズ','次アクション','価格調整回数','継続判定','判定理由','最終更新日','メモ'
                                ];
const SET_HEADER = [
                                  'OurSKU',
                                  '構成SKU',
                                  '構成数量',
                                  '構成ASIN',
                                  'セット名',
                                  '備考',
                                  '構成単価(3ヶ月平均)',
                                  '構成原価小計',
                                  'セット原価合計(3ヶ月)'
                                ];
const VAR_HEADER = [
                                  '親SKU','親ASIN','子SKU','バリエーション名','カラー','サイズ','JAN','登録日','アカウント','備考'
                                ];
const PAY_CONFIG = {
                                  IMAGE_BASE_PAY: 100,
                                  IMAGE_VARIATION_ADD_PAY: 10,

                                  SUPPORT_SINGLE_PAY: 30,
                                  SUPPORT_VARIATION_PAY: 50,

                                  VARIATION_ROW_COLOR: '#d9eaf7'
                                };
const SUPPORT_WORK_SHEET_NAME = '作業一覧';
const SUPPORT_WORK_HEADER = [
                                  '作業ステータス',
                                  'UID（OurSKU）',
                                  'JAN',
                                  'バリエーションSKU',
                                  'ブランド名',
                                  '競合URL',
                                  '競合タイトル',
                                  '商品タイトル',
                                  '5行ボレット',
                                  '商品説明',
                                  '検索キーワード',
                                  '完成画像フォルダ',
                                  '商品サイズ',
                                  'パッケージサイズ',
                                  '競合との違い',

                                  'バリエーション',
                                  'バリエーション区分', // ★追加

                                  '構成数量',

                                  'NG事項',
                                  '親ASIN',
                                  'ASIN',
                                  'SKU（Amazon）',

                                  '仕入先URL①',
                                  '仕入先URL②',

                                  '色(1688表記)',
                                  'サイズ(1688表記)',

                                  'オプション',
                                  'ラクマート備考',

                                  '送信元ブックID',
                                  '送信元シート名',
                                  '送信元行番号',

                                  '画像完了',
                                  '文章完了',
                                  '画像修正取込済み',
                                  '戻し済み',

                                  // ★報酬
                                  '基本単価',
                                  '追加料金',
                                  '合計報酬',

                                  // ★セット管理
                                  'セットキー',
                                  '構成役割',
                                  '資材SKU',
                                  '構成SKU',
                                  '構成数量(一括)'
                                ];
const STATUS_CHOICES = [
                                  '新商品','終売','一旦発注なし','転生','仕入先なし','仕入れ停止',
                                  '自己配送','自己配送後終売','少量納品','強化','仕入先再納品待ち',
                                  '春','夏','秋','冬','ハロウィン','クリスマス','新生活','GW',
                                  '再開'   // ←解除トリガー
                                ];
const IMAGE_OUTSOURCE_CONFIG={HEADER:[
                                  '作業ステータス',
                                  '担当者',
                                  '提出日',
                                  '納期日',

                                  'UID（OurSKU）',
                                  'JAN',
                                  'バリエーションSKU',

                                  'ブランド名',
                                  '競合URL',
                                  '競合タイトル',
                                  '商品タイトル',

                                  '競合との違い',
                                  'バリエーション',
                                  'NG事項',

                                  '仕入先',
                                  '仕入先URL①',
                                  '仕入先URL②',

                                  '色(1688表記)',
                                'サイズ(1688表記)',

                                '商品サイズ',
                                'パッケージサイズ',

                                '構成数量',
                                  'オプション',
                                  'ラクマート備考',

                                  'セットキー',
                                  '構成役割',

                                  '完成画像フォルダ',

                                  'バリエーション親SKU',
                                  'バリエーション区分',
                                  'バリエーション追加数',

                                  '基本単価',
                                  '追加料金',
                                  '合計報酬',

                                  '商品画像構成（7枚）',
                                  'A+構成（6枚）',

                                  '画像完了',
                                  '文章完了',
                                  '画像送信',

                                  '送信元ブックID',
                                  '送信元シート名',
                                  '送信元行番号',
                                  '戻し済み',

                                  '集計キー',
                                  '振分キー',
                                  '集計済み',
                                  '集計日時',
                                  '完了日',
                                  'メモ'
                                ]};
function newProductSubmit_(p){ 
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    if (!p || !p.account) return { ok:false, error:'bad payload' };

    const existing = DUP_findExistingNewProduct_(p);
    if (existing && existing.ourSku){
      return {
        ok:true,
        duplicate:true,
        skipped:true,
        reason:'既存商品あり：新規OurSKU発番なし',
        sku: existing.ourSku,
        ourSku: existing.ourSku,
        jan: existing.jan || '',
        setSku: existing.ourSku,
        setJan: existing.jan || '',
        setItems: []
      };
    }

  if (!p || !p.account) return { ok:false, error:'bad payload' };

  const now       = new Date();
  const account   = p.account;
  const submitter = p.submitter || '';
  const brand = guessBrand_(p.brand || account);
  const yymm      = yymm_(now);

   
  const rawTitle =
    (p.title   && String(p.title).trim()) ||
    (p.amzText && String(p.amzText).trim()) ||
    '';

   
  const titleFromComp = _sanitizeTitleNoUrl_(rawTitle);

   
  const janFromPayload = (p.jan != null && String(p.jan).trim() !== '')
    ? String(p.jan).trim()
    : '';

  const rsp  = { ok:true, sku:'', jan:'', setSku:'', setJan:'', setItems:[], varParent:'', varChildren:[], ourSku:'' };
  const bulk = [];

   
  if (p.isSet && Array.isArray(p.items) && p.items.length){
    const shSet = ensureSheet_(SHEETS.SET, SET_HEADER);
    const shSup = ensureSheet_(SHEETS.SUP, SUP_HEADER);

    const setSku = nextSku_(brand,'SET',yymm);

     
    const setJan = janFromPayload || issueJan_({
      reserver: submitter,
      title   : (titleFromComp || 'セット'),
      asin    : '',
      sku     : setSku
    });

     
const itemsAll = p.items
  .map(it => ({
    sku  : String(it.sku || '').trim(),
    qty  : _normQty_(it.qty, 1),
    color: String(it.color || '').trim(),
    size : String(it.size || '').trim(),
    url  : String(it.url || '').trim()
  }))
   
  .map(it => {
    if (it.sku) return it;
    return {
      ...it,
      sku: nextSku_(brand, 'PART', yymm)
    };
  });

   
 
const parts = itemsAll.filter(it => String(it.sku || '').trim());

     
    parts.forEach(it=>{
      if (it.url){
        shSup.appendRow([
          setSku,
          '',
          it.sku,
          (p.supplierName||'ラクマート'),
          it.url, it.color, it.size,
          '有効', date_(now), date_(now),
          'SET自動'
        ]);
      }
    });

     
    const titleSet = titleFromComp || '';    
    let first = true;

    parts.forEach(it => {
      shSet.appendRow([
        setSku,
        it.sku,
        _normQty_(it.qty, 1),
        '',
        first ? titleSet : '',
        '',
        '',
        '',
        ''
      ]);
      first = false;
    });

     
    bulk.push({
      '親ASIN':'','ASIN':'','SKU（Amazon）':'',
      'タイトル': titleSet,
      '商品価格':'','セール価格':'',
      'JAN': setJan,
      'OurSKU': setSku,
      '構成SKU': parts.map(x=>x.sku).join(', '),
      '構成数量': parts.map(x=>x.qty).join(', '),
      '資材SKU':'',
      '仕入先名':'','仕入先URL':'',
      '色':'','サイズ':'',
      '備考':'セット',
      'アカウント': account,
      '登録日': date_(now)
    });

     
parts.forEach(it => {
   
  if (it.sku === setSku) return;

  bulk.push({
    '親ASIN'      : '',
    'ASIN'        : '',
    'SKU（Amazon）': '',
    'タイトル'      : '資材',
    '商品価格'    : '',
    'セール価格'  : '',
    'JAN'         : '',
    'OurSKU'      : it.sku,
    '構成SKU'     : '',
    '構成数量'    : _normQty_(it.qty, 1),
    '資材SKU'     : it.sku,
    '仕入先名'    : (p.supplierName || 'ラクマート'),
    '仕入先URL'   : it.url || '',
    '色'          : it.color || '',
'サイズ'      : it.size || '',
'バリエーション': it.variation || '',
'備考'        : 'セット資材',
    'アカウント'  : account,
    '登録日'      : date_(now)
  });
});

     
    NEWPROD_upsert_({
      '登録日':dateTime_(now),
      '商品名（仮）': titleSet,
      'ブランド':brand,'カテゴリ':'SET','SKU':setSku,'JAN':setJan,'ASIN':'',
      '仕入先URL':p.supplierUrl||'','色':p.color||'','サイズ':p.size||'',
      'ステータス':'新商品','状態発生日':date_(now),'提出者':submitter,'アカウント':account
    });

    upsertMasterBulk_(bulk);
    APPLY_CLIP_([SHEETS.MASTER, SHEETS.SUP, SHEETS.SET, SHEETS.NEWPROD]);
    try{ MASTER_reapplyStatusDropdown_(); }catch(_){}

    return {
  ok:true,
  setSku,
  setJan,
  ourSku:setSku,
  setItems: itemsAll
};
  }

   
  if (p.isVar && Array.isArray(p.varChildren) && p.varChildren.length){
    const shVar  = ensureSheet_(SHEETS.VAR, VAR_HEADER);

    const parent    = nextSku_(brand,'VAR',yymm);

    const varChildrenRsp = [];
    const childSkus = [];
    p.varChildren.forEach(ch=>{
      const childSku = ch.sku || (
        parent
        + (ch.color?('-'+String(ch.color).toUpperCase()):'')
        + (ch.size ?('-'+String(ch.size ).toUpperCase()):'')
      );

      const childJanFromPayload = (ch.jan != null && String(ch.jan).trim() !== '')
        ? String(ch.jan).trim()
        : '';

      const childJan = childJanFromPayload || issueJan_({
        reserver: submitter,
        title   : (ch.name||''),
        asin    : '',
        sku     : childSku
      });

      shVar.appendRow([
        parent,
        '',
        childSku,
        (ch.name||''),
        (ch.color||''),
        (ch.size||''),
        childJan,
        date_(now), account, ''
      ]);

      bulk.push({
        '親ASIN':'','ASIN':'','SKU（Amazon）':'',
        'タイトル': (ch.name||''),
        '商品価格':'','セール価格':'',
        'JAN': childJan,
        'OurSKU': childSku,
        'バリエーションSKU': parent,
        '構成SKU':'','構成数量':'','資材SKU':'',
        '仕入先名': (p.supplierName||''),
        '仕入先URL': (p.supplierUrl||''),
        '色': (ch.color||''),
'サイズ': (ch.size||''),
'バリエーション':
  (ch.variation || ch.color || ch.size || ''),
'備考':'バリエーション子',
        'アカウント': account,
        '登録日': date_(now)
      });

      varChildrenRsp.push({ childSku, childJan });
      childSkus.push(childSku);
    });

    upsertMasterBulk_(bulk);
    try{ MASTER_reapplyStatusDropdown_(); }catch(_){}

    try{
      RESEARCH_writeBackVarParentBulk_(childSkus, parent, account);
    }catch(e){
      Logger.log('[newProductSubmit_.VAR] writeback err: '+e);
    }

    return {
      ok:true,
      varParent: parent,
      varChildren: varChildrenRsp,
      ourSku: parent,
      sku: parent
    };
  }

   
  const shSup = ensureSheet_(SHEETS.SUP, SUP_HEADER);

  const sku = nextSku_(brand,'GEN',yymm);

  const jan = janFromPayload || issueJan_({
    reserver: submitter,
    title   : (titleFromComp||''),
    asin    : '',
    sku
  });

  const items = Array.isArray(p.items) ? p.items.map(it=>({
    sku  : (it.sku  || '').trim(),
    qty  : _normQty_(it.qty,1),
    color: (it.color|| '').trim(),
    size : (it.size || '').trim(),
    url  : (it.url  || '').trim()
  })) : [];

  items.forEach(it=>{
    if (!it.sku) it.sku = nextSku_(brand,'PART',yymm);
    if (it.url){
      const mat = /-PART-/.test(it.sku) ? it.sku : '';
      shSup.appendRow([
        sku,
        '',
        mat,
        (p.supplierName||'ラクマート'),
        it.url, it.color, it.size,
        '有効', date_(now), date_(now),
        'GEN自動登録'
      ]);
    }
  });

  const parts = items.filter(x => /-PART-/.test(x.sku));
  const comps = parts.map(x => x.sku);
  const qtys  = parts.map(x => _normQty_(x.qty,1));

   
  ensureSheet_(SHEETS.NEWPROD, NEWPROD_HEADER).appendRow([
    dateTime_(now), titleFromComp, brand, 'GEN', sku, jan, '',
    p.supplierUrl||'', p.color||'', p.size||'',
    '新商品', date_(now), submitter, account
  ]);

   
  bulk.push({
    'タイトル': titleFromComp,
    '商品価格':'','セール価格':'',
    'JAN': jan, 'OurSKU': sku,
    '構成SKU': comps.join(', '),
    '構成数量': qtys.join(', '),
    '資材SKU':'',
    '仕入先名': 'ラクマート',
    '仕入先URL': (p.supplierUrl||''),
    '色': p.color||'',
'サイズ': p.size||'',
'バリエーション': p.variation || '',
'備考':'','アカウント': account,'登録日': date_(now)
  });

  upsertMasterBulk_(bulk);
  APPLY_CLIP_([SHEETS.MASTER, SHEETS.SUP, SHEETS.NEWPROD]);

  return { ok:true, sku, jan, ourSku: sku, setItems: items };
  } finally {
    lock.releaseLock();
  }
}
function DUP_findExistingNewProduct_(p){
  const sh = ensureSheet_(SHEETS.MASTER, MASTER_HEADER);
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return null;

  const H = values[0].map(String);
  const idx = name => H.indexOf(name);

  const iJan  = idx('JAN');
  const iOur  = idx('OurSKU');
  const iAcc  = idx('アカウント');
  const iComp = idx('構成SKU');
  const iQty  = idx('構成数量');

  const account = String(p.account || '').trim();
  const jan = String(p.jan || '').trim();

   
  if (jan && iJan >= 0 && iOur >= 0){
    for (let r = 1; r < values.length; r++){
      if (iAcc >= 0 && account && String(values[r][iAcc] || '').trim() !== account) continue;

      if (String(values[r][iJan] || '').trim() === jan){
        return {
          ourSku: String(values[r][iOur] || '').trim(),
          jan
        };
      }
    }
  }

   
  const itemSkus = Array.isArray(p.items)
    ? p.items.map(it => String(it.sku || '').trim()).filter(Boolean)
    : [];

  if (itemSkus.length && iComp >= 0 && iOur >= 0){
    const targetKey = DUP_normSkuList_(itemSkus);

    for (let r = 1; r < values.length; r++){
      if (iAcc >= 0 && account && String(values[r][iAcc] || '').trim() !== account) continue;

      const comp = String(values[r][iComp] || '').trim();
      if (!comp) continue;

      const rowKey = DUP_normSkuList_(comp.split(','));

      if (rowKey && rowKey === targetKey){
        return {
          ourSku: String(values[r][iOur] || '').trim(),
          jan: iJan >= 0 ? String(values[r][iJan] || '').trim() : ''
        };
      }
    }
  }

  return null;
}
function ensureSheet_(name, header){
  const ss = (name===SHEETS.MASTER) ? productMasterBook_() : (name===SHEETS.NEWPROD) ? newprodBook_() : (name===SHEETS.SUP) ? supplierBook_() : book_(); let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (header){
    if (sh.getLastRow()===0){
      sh.getRange(1,1,1,header.length).setValues([header]);
      sh.setFrozenRows(1);
      try{ sh.getRange(1,1,1,header.length).createFilter(); }catch(_){ }
      sh.setColumnWidths(1, header.length, 140);
    }else{
      const Hnow = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
      header.filter(h=>Hnow.indexOf(h)===-1).forEach(h=>{ sh.insertColumnsAfter(sh.getLastColumn(),1); sh.getRange(1,sh.getLastColumn()).setValue(h); });
    }
  }
  return sh;
}
function productMasterBook_(){ return SpreadsheetApp.openById(PRODUCT_MASTER_SUBMASTER_ID); }
function guessBrand_(){return 'QA';}
function yymm_(d){ const y=(''+d.getFullYear()).slice(-2), m=('0'+(d.getMonth()+1)).slice(-2); return y+m; }
function _sanitizeTitleNoUrl_(raw){
  if (raw == null) return '';
  let s = String(raw).trim();
  if (!s) return '';

   
  if (/^=HYPERLINK\(/i.test(s)) {
    try {
       
      const parts = s.split('"');
       
      if (parts.length >= 4) {
        s = parts[3].trim();
      }
    } catch(e){
       
    }
  }

   
  s = s.replace(/https?:\/\/\S+/gi, '').trim();

   
  if (!s) return '';

  return s;
}
function supplierBook_(){ return SpreadsheetApp.openById(SUPPLIER_SUBMASTER_ID); }
function nextSku_(brand, cat, yymm){
  const sh = ensureSheet_(SHEETS.SKU_SEQ, ['KEY','累積件数','最終付番YYMM','最終番号']);

   
  brand = guessBrand_(brand);

  const key = `${brand}-${cat}`;
  const A   = sh.getDataRange().getValues();

  let pos = -1;
  let last = 0;

  for (let i = 1; i < A.length; i++){
    if (String(A[i][0]).trim() === key){
      pos = i;
      last = Number(A[i][3] || 0);
      break;
    }
  }

  const next   = last + 1;
  const serial = ('000' + next).slice(-3);
  const sku    = `${brand}-${cat}-${yymm}-${serial}`;

  if (pos > 0){
    sh.getRange(pos + 1, 2).setValue(Number(A[pos][1] || 0) + 1);  
    sh.getRange(pos + 1, 3).setValue(yymm);                        
    sh.getRange(pos + 1, 4).setValue(next);                        
  }else{
    sh.appendRow([key, 1, yymm, next]);
  }

  return sku;
}
function book_(){ return SpreadsheetApp.openById(SUBMASTER_ID); }
function issueJan_(meta){
  const sh = ensureSheet_(SHEETS.JAN, [
    'プレフィックス','NEXT','JANコード(直近)',
    '使用済','使用日','商品名','ASIN','SKU','予約者'
  ]);

   
  if (sh.getLastRow() === 1){
    ['999999999'].forEach(p =>
      sh.appendRow([p,1,'',false,'','','','',''])
    );
  }

   
  const A = sh.getDataRange().getValues();
  const H = A[0].map(String);
  const idxJan = H.indexOf('JANコード(直近)');
  if (idxJan < 0) throw new Error('JAN台帳に「JANコード(直近)」列がありません');

  const used = new Set();
  for (let r = 1; r < A.length; r++){
    const v = String(A[r][idxJan] || '').trim();
    if (v) used.add(v);
  }

   
  for (let r = 2; r <= A.length; r++){
    const prefix = String(sh.getRange(r,1).getValue() || '').replace(/\D/g,'');
    let   next   = Number(sh.getRange(r,2).getValue() || 1);

    const bodyLen = 12 - prefix.length;
    if (bodyLen <= 0) continue;
    const max = Math.pow(10, bodyLen) - 1;

     
    while (next <= max){
      const body = prefix + String(next).padStart(bodyLen,'0');
      const cd   = ean13_(body);
      const jan  = body + cd;

      if (!used.has(jan)){
         
        sh.getRange(r,2).setValue(next+1);           
        sh.getRange(r,3).setValue(jan);              
        sh.getRange(r,4).setValue(true);             
        sh.getRange(r,5).setValue(date_(new Date()));

        if (meta){
          sh.getRange(r,6).setValue(meta.title    ||'');
          sh.getRange(r,7).setValue(meta.asin     ||'');
          sh.getRange(r,8).setValue(meta.sku      ||'');
          sh.getRange(r,9).setValue(meta.reserver ||'');
        }

        used.add(jan);  
        return jan;
      }

       
      next++;
    }

     
    sh.getRange(r,2).setValue(next);  
  }

  throw new Error('JAN台帳の在庫が尽きました（NEXTを増やすか、新しいプレフィックス行を追加してください）');
}
function ean13_(d12){
  const a = d12.split('').map(n=>+n);
  let s = 0;
  for (let i=0; i<12; i++) s += a[i] * (i%2===0 ? 1 : 3);
  const m = s % 10;
  return (m===0 ? 0 : 10 - m);
}
function date_(d){ return Utilities.formatDate(d, Session.getScriptTimeZone(),'yyyy-MM-dd'); }
function _normQty_(v, def){ const n=Number(_toHalfDigits_(v)); return (Number.isFinite(n)&&n>0)?n:(def==null?1:def); }
function _toHalfDigits_(s){ if (s==null) return ''; return String(s).replace(/[０-９]/g, ch=>String.fromCharCode(ch.charCodeAt(0)-0xFEE0)).replace(/[,\s　]/g,'').trim(); }
function newprodBook_(){ return SpreadsheetApp.openById(NEWPROD_SUBMASTER_ID); }
function dateTime_(d){ return Utilities.formatDate(d, Session.getScriptTimeZone(),'yyyy-MM-dd HH:mm:ss'); }
function upsertMasterBulk_(rows){
  const sh = ensureSheet_(SHEETS.MASTER, MASTER_HEADER);
  const data = sh.getDataRange().getValues();
  const header = data[0];
  const idx = {};
  header.forEach((h,i)=> idx[h]=i+1);

  const map = {};
  for (let i=1;i<data.length;i++){
    const our = data[i][idx['OurSKU']-1];
    if (our) map[our] = i+1;
  }

  let updated=0, inserted=0;

  rows.forEach(r => {
    const our = r['OurSKU'];
    if (!our) return;

    let rowIdx = map[our];

    if (!rowIdx){
      rowIdx = sh.getLastRow()+1;
      map[our] = rowIdx;
      inserted++;
    } else {
      updated++;
    }

     
    for (const key in r){
      const col = idx[key];
      if (!col) continue;

      const value = r[key];
      const range = sh.getRange(rowIdx, col);

      if (value && typeof value === 'object' && value.formula){
        range.setFormula(value.formula);          
      } else if (key === '構成数量') {
         
        range.setNumberFormat('@');
        range.setValue(value === '' || value == null ? '' : String(value));
      } else {
        range.setValue(value);
      }
    }
  });

  return { updated, inserted };
}
function APPLY_CLIP_(names){
  try{
    const ss = book_();
    (names||[]).forEach(n=>{
      const targetSs = (n===SHEETS.MASTER) ? productMasterBook_() : (n===SHEETS.NEWPROD) ? newprodBook_() : (n===SHEETS.SUP) ? supplierBook_() : ss;
      const sh = targetSs.getSheetByName(n);
      if (sh) sh.getDataRange().setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    });
  }catch(_){}
}
function batchNewProductSubmit_(data){

  const packets =
    data && Array.isArray(data.packets)
      ? data.packets
      : [];

         
  const seen = new Set();
  const uniquePackets = [];

  packets.forEach(p => {
    const key = DUP_makeSubmitKey_(p);

    if (seen.has(key)){
      Logger.log('[新商品重複スキップ] ' + key);
      return;
    }

    seen.add(key);
    uniquePackets.push(p);
  });

   if (!uniquePackets.length){
    return {
      ok:false,
      error:'no packets'
    };
  }

  const results = [];
  let success = 0;
  let fail = 0;

  uniquePackets.forEach((p, idx) => {

    try{

  Logger.log(
    '[BEFORE_ROUTE] #' + (idx + 1) +
    ' isSet=' + p.isSet +
    ' setKey=' + p.setKey +
    ' itemCount=' + ((p.items || []).length) +
    ' items=' + JSON.stringify(p.items || [])
  );

  const rsp = newProductSubmit_(p);

  if (rsp && rsp.ok){

    success++;

    let route = {};
    let support = {};

    try{
      const variationText = String(p.variation || '').trim();

      if (variationText){
        route = {
          ok:true,
          skipped:true,
          reason:'バリエーション列あり：バリエ登録後に外注振り分け'
        };
      }else{

        Logger.log(
          '[ROUTE_INPUT] ' +
          JSON.stringify({
            setKey:p.setKey,
            itemCount:(p.items || []).length,
            items:p.items || []
          })
        );

        route = IMG_routeResearchToOutsource_(p, rsp);
      }

    }catch(e){
      route = {
        ok:false,
        outsourceError:String(e)
      };
    }
    
    try{
  const variationText = String(p.variation || '').trim();

  if (variationText){
    support = {
      ok:true,
      skipped:true,
      reason:'バリエーション列あり：就労支援はバリエ登録後に送信',
      written:0
    };
  }else{
    support = SUPPORT_routeResearchToSupport_(p, rsp);
  }

}catch(e){
  support = {
    ok:false,
    outsourceError:String(e),
    written:0
  };
}
    Logger.log('[ROUTE_RESULT #' + (idx + 1) + '] ' + JSON.stringify(route));

    results.push({
  ok:true,
  ...rsp,
  route,
  support
});

  }else{
        fail++;

        results.push({
          ok:false,
          error:(rsp && rsp.error) || 'unknown error',
          route:{}
        });
      }

    }catch(e){

      fail++;

      results.push({
        ok:false,
        error:String(e),
        route:{}
      });
    }
  });

  try{
    MASTER_reapplyStatusDropdown_();
  }catch(_){}

  const imageWritten = results.reduce((sum, r) => {
    return sum + Number(r.route && r.route.written || 0);
  }, 0);

  const supportWritten = results.reduce((sum, r) => {
  return sum + Number(r.support && r.support.written || 0);
}, 0);

  const routeErrors = results
    .map((r, i) =>
      r.route && r.route.outsourceError
        ? '#' + (i + 1) + ': ' + r.route.outsourceError
        : ''
    )
    .filter(Boolean);

  const routeDebug = results.map((r, i) => ({
    no: i + 1,
    ok: r.route && r.route.ok,
    skipped: r.route && r.route.skipped,
    reason: r.route && r.route.reason,
    written: r.route && r.route.written,
    assignedTo: r.route && r.route.assignedTo,
    routeKey: r.route && r.route.routeKey,
    error: r.route && r.route.outsourceError
  }));

  return {
  ok:true,
  processed: uniquePackets.length,
  received: packets.length,
  skippedDuplicateInBatch: packets.length - uniquePackets.length,
  success,
  fail,
  results,

  debugResults: results,
  debugPackets: uniquePackets.map(p => ({
    isSet: p.isSet,
    setKey: p.setKey,
    itemCount: (p.items || []).length,
    items: p.items || []
  })),

  master: success,
  image: imageWritten,
  support: supportWritten,
  variation: 0,

    masterUpdated: success,
    imageRouted: imageWritten,
    supportSent: supportWritten,
    variationSynced: 0,

    routeErrors,
    routeDebug
  };
}
function DUP_makeSubmitKey_(p){
  const account = String(p.account || '').trim();

  const itemSkus = Array.isArray(p.items)
    ? p.items.map(it => String(it.sku || '').trim()).filter(Boolean)
    : [];

   
  if (itemSkus.length){
    return [
      'PARTS',
      account,
      DUP_normSkuList_(itemSkus)
    ].join('__');
  }

  const jan = String(p.jan || '').trim();
  if (jan){
    return ['JAN', account, jan].join('__');
  }

  return [
    'URL',
    account,
    DUP_normUrl_(p.supplierUrl || ''),
    String(p.color || '').trim(),
    String(p.size || '').trim()
  ].join('__');
}
function DUP_normSkuList_(list){
  return (Array.isArray(list) ? list : [])
    .map(v => String(v || '').trim())
    .filter(Boolean)
    .sort()
    .join('|');
}
function IMG_routeResearchToOutsource_(p, result){
  p = p || {};
  result = result || {};

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try{
    const ourSku = String(
      result.ourSku || result.sku || result.setSku || result.varParent || ''
    ).trim();

    if (!ourSku){
      throw new Error('画像待機リスト登録失敗：OurSKUが空です。');
    }

    const sh = IMG_WAIT_getSheet_();
    const routeKey = String(IMG_makeRouteKey_(p, result)).trim();

    if (IMG_WAIT_routeKeyExists_(sh, routeKey + '__0')){
      return {
        ok: true,
        skipped: true,
        reason: '待機リストへ登録済み',
        routeKey: routeKey,
        written: 0
      };
    }

    const folderUrl = IMG_createImageFolderUrl_(
      ourSku,
      p.title || p.amzText || p.brand || ''
    );

     
    let rawItems = [];

    if (p.isSet || p.setKey){

   
  if (Array.isArray(p.items) && p.items.length){
    rawItems = p.items;
  }
   
  else if (Array.isArray(result.setItems) && result.setItems.length){
    rawItems = result.setItems;
  }
   
  else{
    rawItems = IMG_getSetComponentsSafe_(ourSku);
  }

}

else{
      rawItems =
        Array.isArray(p.items) && p.items.length
          ? p.items
          : [{
              sku: ourSku,
              qty: p.qty || 1,
              color: p.color || '',
              size: p.size || '',
              url: p.supplierUrl || ''
            }];
    }

    let items = rawItems;

    if (p.isSet || p.setKey){
      const setTitle = String(p.title || p.amzText || '').trim();

      const setMain = {
        sku: ourSku,
        qty: '',
        color: '',
        size: '',
        url: p.supplierUrl || '',
        roleText: 'セット商品',
        titleText: setTitle
      };

      const detailItems = rawItems.map((it, index) => ({
        ...it,
        sku:
          String(it.sku || '').trim() === String(ourSku || '').trim()
            ? (ourSku + '-MAIN')
            : String(it.sku || ''),
        qty: _normQty_(it.qty, 1),
        roleText: index === 0 ? '本体' : '付属',
        titleText: String(
          it.title ||
          it.name ||
          it.color ||
          it.size ||
          it.sku ||
          ''
        ).trim()
      }));

      items = [setMain, ...detailItems];
    }

    let written = 0;
    let lastRowNo = 0;

    items.forEach((it, index) => {
      it = it || {};

      const isMain = index === 0;

      const itemSku = String(
        isMain ? ourSku : (it.sku || '')
      ).trim();

      const role =
        it.roleText ||
        (
          p.varParent || p.variationSku
            ? (isMain ? '親' : 'バリエ')
            : (
                isMain
                  ? (p.isSet || p.setKey ? 'セット商品' : '単品')
                  : (it.color || it.size || String(it.sku || '') || '資材')
              )
        );

      const qty =
        it.qty === ''
          ? ''
          : _normQty_(it.qty || p.qty, 1);

      const productSize =
        (role === '本体' || role === '単品')
          ? (p.productSize || '')
          : '';

      const packageSize =
        (role === '本体' || role === '単品')
          ? (p.packageSize || '')
          : '';

       
      const supplierInfo =
  itemSku
    ? (IMG_getSupplierInfoBySku_(itemSku) || {})
    : {};

const supplierUrl =
  role === 'セット商品'
    ? ''
    : (
        it.url ||
        it.supplierUrl ||
        p.supplierUrl ||
        supplierInfo.supplierUrl ||
        ''
      );

       
      const color =
        role === 'セット商品'
          ? ''
          : (it.color || p.color || '');

      const size =
        role === 'セット商品'
          ? ''
          : (it.size || p.size || '');

      const basePay =
        isMain ? (PAY_CONFIG.IMAGE_BASE_PAY || 100) : 0;

      const isGroupedItem = Boolean(
        p.isSet || p.setKey || p.isVar || p.varParent || p.variationSku
      );

      const rowObj = {
         
        '作業ステータス':
          isGroupedItem ? (isMain ? '未配布' : '') : '未配布',
        '担当者': '',
        '提出日': '',
        '納期日': '',

        'UID（OurSKU）': itemSku || ourSku,
        'JAN': isMain
          ? (result.jan || result.setJan || p.jan || '')
          : (it.jan || ''),
        'バリエーションSKU':
          p.variationSku || p.varParent || result.varParent || '',

        'ブランド名': p.account || p.brand || '',
        '競合URL': IMG_cleanAmazonUrl_(
          p.amazonUrl || p.compUrl || p.amzUrl || ''
        ),
        '競合タイトル':
          it.titleText ||
          p.compTitle ||
          p.competitorTitle ||
          p.title ||
          p.amzText ||
          '',
        '商品タイトル': '',  

        '競合との違い': p.diff || p.difference || '',
        'バリエーション':
          it.variation || p.variationText || p.variation || '',
        'NG事項': p.ng || p.ngText || '',

        '仕入先': p.supplier || p.supplierName || '',
        '仕入先URL①': supplierUrl,
        '仕入先URL②': p.supplierUrl2 || '',

        '色(1688表記)': color,
        'サイズ(1688表記)': size,

        '商品サイズ': productSize,
        'パッケージサイズ': packageSize,

        '構成数量': qty,
        'オプション': p.option || '',
        'ラクマート備考': p.rakumartMemo || '',

        'セットキー': p.setKey || (p.isSet ? ourSku : ''),
        '構成役割': role,

        '完成画像フォルダ': isMain ? folderUrl : '',

        'バリエーション親SKU':
          p.variationSku || p.varParent || result.varParent || '',
        'バリエーション区分':
          p.varParent || p.variationSku
            ? (isMain ? '親' : 'バリエ')
            : '',
        'バリエーション追加数': 0,

        '基本単価': basePay,
        '追加料金': 0,
        '合計報酬': basePay,

        '商品画像構成（7枚）':
          isMain ? '全画像作成' : 'セット構成確認用',
        'A+構成（6枚）':
          isMain ? 'A+画像作成' : '',

        '画像完了': false,
        '文章完了': false,
        '画像送信': '',

        '送信元ブックID': p.sourceBookId || '',
        '送信元シート名': p.sourceSheetName || '',
        '送信元行番号': p.sourceRow || '',
        '戻し済み': false,

        '集計キー': ourSku,
        '振分キー': routeKey + '__' + index,
        '集計済み': false,
        '集計日時': '',
        '完了日': '',
        'メモ': ''
      };

      lastRowNo = IMG_WAIT_append_(sh, rowObj);

      if (
  p.isSet ||
  p.setKey ||
  p.isVar ||
  p.varParent ||
  p.variationSku
){
  IMG_applySetColor_(
    sh,
    lastRowNo,
    p.setKey ||
    p.varParent ||
    p.variationSku ||
    ourSku
  );
}

      written++;
    });

    SpreadsheetApp.flush();

    return {
      ok: true,
      waiting: true,
      assignedTo: '',
      deadlineDate: '',
      routeKey: routeKey,
      rowNo: lastRowNo,
      written: written
    };

  }finally{
    lock.releaseLock();
  }
}
function IMG_WAIT_getSheet_(){
  const bookId = IMG_BATCH_CONFIG.WAITING_BOOK_ID;
  const sheetName = IMG_BATCH_CONFIG.WAITING_SHEET_NAME;
  const ss = SpreadsheetApp.openById(bookId);
  let sh = ss.getSheetByName(sheetName);

  if (!sh){
    sh = ss.insertSheet(sheetName);
    sh.getRange(1, 1, 1, IMAGE_OUTSOURCE_CONFIG.HEADER.length)
      .setValues([IMAGE_OUTSOURCE_CONFIG.HEADER]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function IMG_makeRouteKey_(p, result){
  const sourceBookId = p.sourceBookId || '';
  const sourceRow = p.sourceRow || '';

  if (sourceBookId && sourceRow){
    return sourceBookId + '__' + sourceRow;
  }

  return result.ourSku || result.sku || result.setSku || '';
}
function IMG_WAIT_routeKeyExists_(sh, routeKey){
  if (!routeKey || sh.getLastRow() < 2) return false;

  const H = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
    .map(v => String(v || '').trim());
  const iKey = H.indexOf('振分キー');
  if (iKey < 0) return false;

  return sh.getRange(2, iKey + 1, sh.getLastRow() - 1, 1)
    .getDisplayValues()
    .some(row => String(row[0] || '').trim() === String(routeKey).trim());
}
function IMG_createImageFolderUrl_(ourSku, title){
  try{
    const root = DriveApp.getFolderById(IMG_FOLDER_ROOT_ID);

    const safeTitle = String(title || '')
      .replace(/[\\/:*?"<>|]/g, '')
      .substring(0, 30);

    const folderName = [
      ourSku || 'NO_SKU',
      safeTitle
    ].filter(Boolean).join('_');

    const folder = root.createFolder(folderName);

    return folder.getUrl();

  }catch(e){
    Logger.log('[IMG_createImageFolderUrl_] ' + e);
    return 'フォルダ作成エラー: ' + e;
  }
}
function IMG_getSupplierInfoBySku_(sku){
  const empty = {
    supplierUrl: '',
    color: '',
    size: ''
  };

  const cleanSku = String(sku || '')
    .replace(/×.*$/, '')
    .trim();

  if (!cleanSku) return empty;

  try{
    const sh = ensureSheet_(SHEETS.SUP, SUP_HEADER);
    const values = sh.getDataRange().getValues();

    if (values.length < 2) return empty;

    const H = values[0].map(v => String(v || '').trim());
    const idx = name => H.indexOf(name);

    const iOur = idx('OurSKU');
    const iMat = idx('資材SKU');
    const iUrl = idx('仕入先URL');
    const iColor = idx('色');
    const iSize = idx('サイズ');

     
    const result = {
      supplierUrl: '',
      color: '',
      size: ''
    };

    function collectByMatch_(matchType){
      for (let r = values.length - 1; r >= 1; r--){
        const our =
          iOur >= 0
            ? String(values[r][iOur] || '').replace(/×.*$/, '').trim()
            : '';

        const mat =
          iMat >= 0
            ? String(values[r][iMat] || '').replace(/×.*$/, '').trim()
            : '';

        const matched =
          matchType === 'material'
            ? mat === cleanSku
            : our === cleanSku;

        if (!matched) continue;

        const url =
          iUrl >= 0
            ? String(values[r][iUrl] || '').trim()
            : '';

        const color =
          iColor >= 0
            ? String(values[r][iColor] || '').trim()
            : '';

        const size =
          iSize >= 0
            ? String(values[r][iSize] || '').trim()
            : '';

        if (!result.supplierUrl && url){
          result.supplierUrl = url;
        }

        if (!result.color && color){
          result.color = color;
        }

        if (!result.size && size){
          result.size = size;
        }

        if (result.supplierUrl && result.color && result.size){
          return;
        }
      }
    }

    collectByMatch_('material');

    if (!(result.supplierUrl && result.color && result.size)){
      collectByMatch_('our');
    }

    return result;

  }catch(e){
    Logger.log('[IMG_getSupplierInfoBySku_] ' + e);
    return empty;
  }
}
function IMG_cleanAmazonUrl_(v){
  const s = String(v || '').trim();

  if (/rakumart\.com/i.test(s)) return '';
  if (/1688\.com/i.test(s)) return '';
  if (/taobao\.com/i.test(s)) return '';
  if (/tmall\.com/i.test(s)) return '';

  if (/^https?:\/\/(www\.)?amazon\.co\.jp\//i.test(s)) return s;
  if (/^https?:\/\/amzn\.asia\//i.test(s)) return s;

  return '';
}
function IMG_WAIT_append_(sh, rowObj){
  const rowNo = IMG_appendByHeader_(sh, rowObj);
  if (typeof IMG_forceSetAfterAppend_ === 'function'){
    IMG_forceSetAfterAppend_(sh, rowNo, rowObj);
  }
  return rowNo;
}
function IMG_appendByHeader_(sh, obj){
  const H = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0]
    .map(v => String(v || '').trim());

  const iKey = H.indexOf('UID（OurSKU）');

  let rowNo = sh.getLastRow() + 1;

  if (iKey >= 0){
    const vals = sh.getRange(2, iKey + 1, Math.max(1, sh.getMaxRows() - 1), 1).getValues();

    for (let i = 0; i < vals.length; i++){
      if (!String(vals[i][0] || '').trim()){
        rowNo = i + 2;
        break;
      }
    }
  }

  const row = H.map(h => obj[h] != null ? obj[h] : '');

  sh.getRange(rowNo, 1, 1, row.length).setValues([row]);

  return rowNo;
}
function IMG_forceSetAfterAppend_(sh, rowNo, obj){
  const H = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0]
    .map(v => String(v || '').trim());

  Object.keys(obj).forEach(name => {
    const col = H.indexOf(name) + 1;
    if (col > 0){
      sh.getRange(rowNo, col).setValue(obj[name]);
    }
  });
}
function SUPPORT_routeResearchToSupport_(p, result){

  const sh = SUPPORT_ensureSheet_();

   
   
  const supportBrandRaw = String(p.account || p.brand || '').trim();
  const supportBrandKey = supportBrandRaw
    .replace(/[\s　]/g, '')
    .toUpperCase();

  let supportBrand = supportBrandRaw;

  if (supportBrandKey === 'HAPPYSUGAR'){
    supportBrand = 'HAPPY SUGAR';
  }
  else if (supportBrandKey === 'SUNNYGLOW'){
    supportBrand = 'Sunny Glow';
  }
  else if (supportBrandKey === 'AKAAKA'){
    supportBrand = 'Akaaka';
  }

  const ourSku = result.ourSku || result.sku || result.setSku || '';
  if (!ourSku) return { ok:false, written:0, reason:'ourSku empty' };

  const sourceBookId = p.sourceBookId || '';
  const sourceRow = p.sourceRow || '';
  const routeKey = sourceBookId + '__' + sourceRow;

  if (sourceBookId && sourceRow && SUPPORT_taskExists_(routeKey)){
    return { ok:true, skipped:true, written:0, reason:'リンクアップは既に送信済み' };
  }

  let rawItems = [];

  if (p.isSet || p.setKey){

  if (Array.isArray(p.items) && p.items.length){
    rawItems = p.items;
  }
  else if (Array.isArray(result.setItems) && result.setItems.length){
    rawItems = result.setItems;
  }
  else{
    rawItems = IMG_getSetComponentsSafe_(ourSku);
  }

}

else{
    rawItems =
      Array.isArray(p.items) && p.items.length
        ? p.items
        : [{
            sku: ourSku,
            qty: p.qty || 1,
            color: p.color || '',
            size: p.size || '',
            url: p.supplierUrl || ''
          }];
  }

  let items = rawItems;

  if (p.isSet || p.setKey){
    const setTitle = String(p.title || p.amzText || '').trim();

    const setMain = {
      sku: ourSku,
      qty: '',
      color: '',
      size: '',
      url: p.supplierUrl || '',
      roleText: 'セット商品',
      titleText: setTitle
    };

    const detailItems = rawItems.map((it, index) => ({
      ...it,
      sku:
        String(it.sku || '').trim() === String(ourSku || '').trim()
          ? (ourSku + '-MAIN')
          : String(it.sku || ''),
      qty: _normQty_(it.qty, 1),
      roleText: index === 0 ? '本体' : '付属',
      titleText: String(
        it.title ||
        it.name ||
        it.color ||
        it.size ||
        it.sku ||
        ''
      ).trim()
    }));

    items = [setMain, ...detailItems];
  }

  const compSkus = rawItems.map(x => String(x.sku || '')).filter(Boolean);
  const compQtys = rawItems.map(x => _normQty_(x.qty, 1));

  let written = 0;

  items.forEach((it, index) => {
    const isMain = index === 0;

    let variationType = '';

    if (p.varParent || p.variationSku){
      variationType = isMain ? '親' : 'バリエ';
    }

    if (p.isSet || p.setKey){
      variationType = isMain ? '親' : '付属';
    }

    const role =
      it.roleText ||
      (
        p.varParent || p.variationSku
          ? (isMain ? '親' : 'バリエ')
          : (
              isMain
                ? (p.isSet || p.setKey ? 'セット商品' : '単品')
                : (it.color || it.size || String(it.sku || '') || '資材')
            )
      );

    const qty =
      it.qty === ''
        ? ''
        : _normQty_(it.qty || p.qty, 1);

    const productSize =
  (role === '本体' || role === '単品')
    ? (p.productSize || '')
    : '';

const packageSize =
  (role === '本体' || role === '単品')
    ? (p.packageSize || '')
    : '';

    const pay =
      isMain ? (PAY_CONFIG.SUPPORT_SINGLE_PAY || 30) : 0;

      const isSetChildRow =
  (p.isSet || p.setKey) && role !== 'セット商品';

  

    const isGroupedItem = Boolean(
      p.isSet || p.setKey || p.varParent || p.variationSku
    );

    const rowObj = {
       
      '作業ステータス':
        isGroupedItem ? (isMain ? '未着手' : '') : '未着手',
       
       
      'UID（OurSKU）':
        (p.isSet || p.setKey)
          ? ourSku
          : (isMain ? ourSku : String(it.sku || '')),
      'JAN': isMain ? (result.jan || result.setJan || '') : '',
      'バリエーションSKU': p.variationSku || p.varParent || result.varParent || '',
      'バリエーション区分': variationType,

      'ブランド名': supportBrand,
      '競合URL': IMG_cleanAmazonUrl_(p.amazonUrl || p.compUrl || p.amzUrl || ''),
      '競合タイトル': it.titleText || p.title || p.amzText || '',
      '商品タイトル': '',

      '商品サイズ': productSize,
      'パッケージサイズ': packageSize,
      '競合との違い': p.diff || '',
      'バリエーション': it.variation || p.variationText || p.variation || '',
      'NG事項': p.ng || '',
      'オプション': p.option || '',
      'ラクマート備考': p.rakumartMemo || '',

      '仕入先URL①':
  role === 'セット商品'
    ? ''
    : (it.url || p.supplierUrl || ''),

'色(1688表記)':
  role === 'セット商品'
    ? ''
    : (it.color || p.color || ''),

'サイズ(1688表記)':
  role === 'セット商品'
    ? ''
    : (it.size || p.size || ''),

      '構成数量': qty,
      'セットキー': p.setKey || (p.isSet ? ourSku : ''),
      '構成役割': role,
      '資材SKU': isMain ? '' : String(it.sku || ''),
      '構成SKU': isMain ? compSkus.join(', ') : '',
      '構成数量(一括)': isMain ? compQtys.join(', ') : '',

      '基本単価': pay,
      '追加料金': 0,
      '合計報酬': pay,

      '送信元ブックID': sourceBookId,
      '送信元シート名': p.sourceSheetName || '',
      '送信元行番号': sourceRow,

     '画像完了': isSetChildRow ? '' : false,
'文章完了': isSetChildRow ? '' : false,
     '画像修正取込済み': isSetChildRow ? '' : false,
'戻し済み': isSetChildRow ? '' : false,
    };

    const rowNo = SUPPORT_appendByHeader_(sh, rowObj);

     
    const actualRowNo = SUPPORT_finalizeStatusCell_(
      sh,
      rowNo,
      isMain ? ourSku : String(it.sku || ''),
      !isGroupedItem || isMain
    );

     
    {
      const supportHeader = sh.getRange(1, 1, 1, sh.getLastColumn())
        .getValues()[0]
        .map(v => String(v || '').trim());
      const productTitleCol = supportHeader.indexOf('商品タイトル') + 1;

      const isVariationChild = Boolean(
        (p.varParent || p.variationSku) && !isMain
      );
      if (isVariationChild && productTitleCol > 0){
        sh.getRange(actualRowNo, productTitleCol).clearContent();
      }
    }

    if (p.isSet || p.setKey){
      IMG_applySetColor_(sh, rowNo, p.setKey || ourSku);
    }

    written++;
  });

  return { ok:true, written };
}
function SUPPORT_ensureSheet_(){
  const ss = SpreadsheetApp.openById(SUPPORT_WORK_BOOK_ID);
  let sh = ss.getSheetByName(SUPPORT_WORK_SHEET_NAME);

  if (!sh){
    sh = ss.insertSheet(SUPPORT_WORK_SHEET_NAME);
  }

  if (sh.getLastRow() === 0){
    sh.getRange(1,1,1,SUPPORT_WORK_HEADER.length).setValues([SUPPORT_WORK_HEADER]);
    sh.setFrozenRows(1);
  }else{
    const H = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
    SUPPORT_WORK_HEADER.forEach(h => {
      if (H.indexOf(h) === -1){
        sh.insertColumnAfter(sh.getLastColumn());
        sh.getRange(1, sh.getLastColumn()).setValue(h);
      }
    });
  }

  try{
    sh.getDataRange().setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  }catch(_){}

  return sh;
}
function SUPPORT_appendByHeader_(sh, obj){
  const rawH = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0];

  const H = rawH.map(v =>
    String(v || '')
      .replace(/\s|　/g, '')
      .trim()
  );

  let rowNo = sh.getLastRow() + 1;

  const iUid = H.indexOf('UID（OurSKU）'.replace(/\s|　/g, ''));
  if (iUid >= 0){
    const vals = sh.getRange(2, iUid + 1, Math.max(1, sh.getMaxRows() - 1), 1).getValues();

    for (let i = 0; i < vals.length; i++){
      if (!String(vals[i][0] || '').trim()){
        rowNo = i + 2;
        break;
      }
    }
  }

  const row = H.map(h => {
    const key = Object.keys(obj).find(k =>
      String(k || '').replace(/\s|　/g, '').trim() === h
    );
    return key ? obj[key] : '';
  });

  sh.getRange(rowNo, 1, 1, row.length).setValues([row]);

  return rowNo;
}
function SUPPORT_finalizeStatusCell_(sh, rowNo, expectedUid, isParent){
  const H = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
    .map(v => String(v || '').trim());

  const statusCol = H.indexOf('作業ステータス') + 1;
  const uidCol = H.indexOf('UID（OurSKU）') + 1;
  if (statusCol <= 0) return rowNo;

  let actualRow = Number(rowNo) || 0;
  const uid = String(expectedUid || '').trim();

   
  if (uid && uidCol > 0){
    const currentUid = actualRow >= 2
      ? String(sh.getRange(actualRow, uidCol).getDisplayValue() || '').trim()
      : '';

    if (currentUid !== uid && sh.getLastRow() >= 2){
      const uidValues = sh.getRange(2, uidCol, sh.getLastRow() - 1, 1)
        .getDisplayValues();

      for (let i = uidValues.length - 1; i >= 0; i--){
        if (String(uidValues[i][0] || '').trim() === uid){
          actualRow = i + 2;
          break;
        }
      }
    }
  }

  if (actualRow < 2) return rowNo;

  const cell = sh.getRange(actualRow, statusCol);

  if (isParent){
     
    cell.setValue('未着手');
  }else{
     
    cell.clearContent();
    cell.clearDataValidations();
  }

  return actualRow;
}
function MASTER_reapplyStatusDropdown_(){
  MASTER_KEEPSAFE_StatusColumn_();    
  MASTER_applyStatusValidation_();    
}
function MASTER_KEEPSAFE_StatusColumn_(){
  const sh = ensureSheet_(SHEETS.MASTER, MASTER_HEADER);
  const W  = Math.max(1, sh.getLastColumn());
  const H  = sh.getRange(1,1,1,W).getValues()[0].map(String);
  const iSale = H.indexOf('セール価格');       
  let   iStat = H.indexOf('ステータス');        
  if (iSale < 0) return;  

  if (iStat < 0){
    sh.insertColumnAfter(iSale+1);
    sh.getRange(1, iSale+2).setValue('ステータス');
    iStat = iSale + 1;
  } else if (iStat !== iSale+1){
    try{ sh.moveColumns(sh.getRange(1, iStat+1, 1, 1), iSale+2); }catch(_){}
    iStat = iSale + 1;
  }

  try{ sh.getDataRange().setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);}catch(_){}
}
function MASTER_applyStatusValidation_(){
  const sh = ensureSheet_(SHEETS.MASTER, MASTER_HEADER);
  const W  = Math.max(1, sh.getLastColumn());
  const H  = sh.getRange(1,1,1,W).getValues()[0].map(String);
  const iStat = H.indexOf('ステータス');
  if (iStat < 0) return;

   
  const choices = [
    '新商品','終売','一旦発注なし','転生','仕入先なし',
    '自己配送','自己配送後終売','少量納品','強化','仕入先再納品待ち',
    '春','夏','秋','冬','ハロウィン','クリスマス','新生活','GW',
    '仕入れ停止'
  ];

  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(choices, true)
    .setAllowInvalid(true)
    .setHelpText('ステータスを選択（解除は「再開」）')
    .build();

  const last = Math.max(2, sh.getLastRow());
  sh.getRange(2, iStat+1, last-1, 1).setDataValidation(rule);
  try{ sh.getRange(1,1,last,W).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP); }catch(_){}
}
function NEWPROD_upsert_(obj){
  const sh = ensureSheet_(SHEETS.NEWPROD, NEWPROD_HEADER);
  const H  = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);

  const idxAsin = H.indexOf('ASIN');
  const idxSku  = H.indexOf('SKU');
  const idxJan  = H.indexOf('JAN');

  const idxTestStart = H.indexOf('テスト開始日');
  const idxElapsed   = H.indexOf('経過日数');
  const idxPhase     = H.indexOf('フェーズ');
  const idxLastUpd   = H.indexOf('最終更新日');

  const qAsin = obj['ASIN'] ? String(obj['ASIN']).trim() : '';
  const qSku  = obj['SKU']  ? String(obj['SKU']).trim()  : '';
  const qJan  = obj['JAN']  ? String(obj['JAN']).trim()  : '';

  const last = sh.getLastRow();
  let hitRow = -1;

  if (last >= 2){
    const A = sh.getRange(2,1,last-1,sh.getLastColumn()).getValues();

     
    if (qAsin && idxAsin >= 0){
      for (let r = 0; r < A.length; r++){
        const rowAsin = String(A[r][idxAsin] || '').trim();
        if (rowAsin && rowAsin === qAsin){
          hitRow = r + 2;
          break;
        }
      }
    }

     
    if (hitRow < 0 && qSku && idxSku >= 0){
      for (let r = 0; r < A.length; r++){
        const rowSku = String(A[r][idxSku] || '').trim();
        if (rowSku && rowSku === qSku){
          hitRow = r + 2;
          break;
        }
      }
    }

     
    if (hitRow < 0 && qJan && idxJan >= 0){
      for (let r = 0; r < A.length; r++){
        const rowJan = String(A[r][idxJan] || '').trim();
        if (rowJan && rowJan === qJan){
          hitRow = r + 2;
          break;
        }
      }
    }
  }

  if (hitRow > 0){
    const cur = sh.getRange(hitRow,1,1,sh.getLastColumn()).getValues()[0];

     
    H.forEach((h,i) => {
      if (Object.prototype.hasOwnProperty.call(obj, h) && obj[h] !== undefined && obj[h] !== ''){
        cur[i] = obj[h];
      }
    });

     
    if (idxLastUpd >= 0){
      cur[idxLastUpd] = new Date();
    }

     
    if (idxTestStart >= 0 && idxElapsed >= 0){
      const start = cur[idxTestStart];
      if (start){
        const d0 = new Date(start);
        if (!isNaN(d0)){
          const diff = Math.floor((new Date() - d0) / 86400000);
          cur[idxElapsed] = diff >= 0 ? diff : 0;
        }
      }
    }

    sh.getRange(hitRow,1,1,sh.getLastColumn()).setValues([cur]);
  } else {
    const line = H.map(h => (obj[h] !== undefined ? obj[h] : ''));

     
    if (idxTestStart >= 0 && !line[idxTestStart]) line[idxTestStart] = new Date();
    if (idxElapsed   >= 0 && line[idxElapsed] === '') line[idxElapsed] = 0;
    if (idxPhase     >= 0 && !line[idxPhase]) line[idxPhase] = '登録のみ';
    if (idxLastUpd   >= 0 && !line[idxLastUpd]) line[idxLastUpd] = new Date();

    sh.appendRow(line);
  }

  try{
    sh.getDataRange().setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  }catch(_){}
}
function IMG_applySetColor_(sh, rowNo, setKey){
  if (!setKey) return;

  const color = IMG_getSetColor_(setKey);

  sh.getRange(rowNo, 1, 1, sh.getLastColumn())
    .setBackground(color);
}
function IMG_getSetColor_(setKey){
  const colors = [
    '#d9ead3',
    '#d9eaf7',
    '#fff2cc',
    '#eadcf8',
    '#fce4d6',
    '#d0e0e3'
  ];

  const s = String(setKey || '');
  let n = 0;

  for (let i = 0; i < s.length; i++){
    n += s.charCodeAt(i);
  }

  return colors[n % colors.length];
}
function DUP_normUrl_(url){
  return String(url || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/[?&]fromPlatform=[^&]*/ig, '')
    .replace(/[?&]recommendedGoods=[^&]*/ig, '')
    .replace(/[?&]source=[^&]*/ig, '')
    .replace(/[?&]+$/g, '')
    .toLowerCase();
}
function var_adopt_sets_(data){
  try{
    const sets = (data && data.setSkus) || [];
    const childSkus = (Array.isArray(sets) ? sets : []).map(s => String(s||'').trim()).filter(Boolean);
    if (!childSkus.length) return { ok:false, error:'no setSkus' };

    const now       = new Date();
    let   account   = String((data && data.account) || '').trim();
    const submitter = data && data.submitter || '';
    const title     = data && data.title || '';

     
    if (!account){
      account = guessAccountFromChildSkus_(childSkus) || '';
    }

     
    const brand = guessBrand_(account || '');
    const yymm  = yymm_(now);
    const parent = nextSku_(brand, 'VAR', yymm);

    const shVar = ensureSheet_(SHEETS.VAR, VAR_HEADER);

    const bulkMaster = [];

    childSkus.forEach(sku => {
      const tj = MASTER_getTitleJanByOurSku_(sku);
      shVar.appendRow([
        parent,                
        '',                    
        sku,                   
        tj.title || title || '',
        '', '',                
        tj.jan || '',
        date_(now), account, ''
      ]);
      bulkMaster.push({
        'OurSKU'         : sku,
        'タイトル'        : tj.title || title || '',
        'バリエーションSKU': parent
      });
    });

    if (bulkMaster.length) upsertMasterBulk_(bulkMaster);

     
    try{
      RESEARCH_writeBackVarParentBulk_(childSkus, parent, account);
    }catch(e){
      Logger.log('[var_adopt_sets_] writeback err: '+e);
    }

    try{
  IMG_updateVariationPayAndColor_(parent, childSkus);
}catch(e){
  Logger.log('[IMG_updateVariationPayAndColor_] ' + e);
}
let imageRoute = {};

try{
  imageRoute = IMG_routeVariationGroup_(parent, childSkus, {
    compUrl: String(
  (data && (
    data.compUrl ||
    data.amazonUrl ||
    data.amzUrl ||
    data.competitorUrl
  )) || ''
),
    compTitle: String((data && data.compTitle) || title || ''),
    productSize: String((data && data.productSize) || ''),
    packageSize: String((data && data.packageSize) || ''),
    diff: String((data && data.diff) || ''),
    variationText: String((data && data.variationText) || ''),
     
    variationTextMap:
      (data && data.variationTextMap && typeof data.variationTextMap === 'object')
        ? data.variationTextMap
        : {},
    variationMetaMap:
      (data && data.variationMetaMap && typeof data.variationMetaMap === 'object')
        ? data.variationMetaMap
        : {},
    sourceBookId: String((data && data.sourceBookId) || ''),
    sourceSheetName: String((data && data.sourceSheetName) || ''),
    sourceRow: String((data && data.sourceRow) || ''),
    ng: String((data && data.ng) || ''),
    option: String((data && data.option) || ''),
    rakumartMemo: String((data && data.rakumartMemo) || '')
  });
}catch(e){
  imageRoute = { ok:false, error:String(e) };
  Logger.log('[IMG_routeVariationGroup_] ' + e);
}

let supportRoute = {};

try{

  Logger.log(
  '★★SET→LINKUP開始★★ ' +
  JSON.stringify({
    parent: parent,
    childSkus: childSkus,
    variationTextMap:
      (data && data.variationTextMap) || {},
    variationMetaMap:
      (data && data.variationMetaMap) || {}
  })
);
  supportRoute = SUPPORT_routeVariationGroup_(parent, childSkus, {
    compUrl: String(
  (data && (
    data.compUrl ||
    data.amazonUrl ||
    data.amzUrl ||
    data.competitorUrl
  )) || ''
),
    compTitle: String((data && data.compTitle) || title || ''),
    productSize: String((data && data.productSize) || ''),
    packageSize: String((data && data.packageSize) || ''),
    diff: String((data && data.diff) || ''),
    variationText: String((data && data.variationText) || ''),
     
    variationTextMap:
      (data && data.variationTextMap && typeof data.variationTextMap === 'object')
        ? data.variationTextMap
        : {},
    variationMetaMap:
      (data && data.variationMetaMap && typeof data.variationMetaMap === 'object')
        ? data.variationMetaMap
        : {},
    sourceBookId: String((data && data.sourceBookId) || ''),
    sourceSheetName: String((data && data.sourceSheetName) || ''),
    sourceRow: String((data && data.sourceRow) || ''),
    ng: String((data && data.ng) || ''),
    option: String((data && data.option) || ''),
    rakumartMemo: String((data && data.rakumartMemo) || '')
  });

  Logger.log(
  '★★SET→LINKUP結果★★ ' +
  JSON.stringify(supportRoute)
);
}catch(e){
  supportRoute = { ok:false, error:String(e) };
  Logger.log('[SUPPORT_routeVariationGroup_ERROR] ' + (e.stack || e));
}


    return {
  ok:true,
  varParent: parent,
  children: childSkus,
  sku: parent,
  ourSku: parent,
  imageRoute: imageRoute,
  supportRoute: supportRoute
};
  }catch(e){
    return { ok:false, error:String(e) };
  }
}
function MASTER_getTitleJanByOurSku_(our){
  const sh=ensureSheet_(SHEETS.MASTER, MASTER_HEADER);
  const A=sh.getDataRange().getValues(), H=A[0].map(String);
  const iOur=H.indexOf('OurSKU'), iJan=H.indexOf('JAN'), iTitle=H.indexOf('タイトル');
  for (let r=1;r<A.length;r++){
    if (String(A[r][iOur]||'').trim()===our){
      return { title: String(A[r][iTitle]||'').trim(), jan: String(A[r][iJan]||'').trim() };
    }
  }
  return { title:'', jan:'' };
}
function RESEARCH_writeBackVarParentBulk_(childSkus, parentSku, account){
  try{
     
    const children = (Array.isArray(childSkus) ? childSkus : [])
      .map(s => String(s||'').trim())
      .filter(Boolean);
    const parent = String(parentSku || '').trim();

    if (!children.length || !parent){
      Logger.log('[VAR writeback] invalid args');
      return false;
    }

    const childSet = new Set(children);
    const masterSs = book_();
    const staffTargets = [];

     
    const subId = (typeof SUBMASTER_ID !== 'undefined') ? SUBMASTER_ID : '';

     
    if (account && String(account).trim() !== ''){
      try{
        if (typeof researchBook_ === 'function'){
          const ss = researchBook_(account);
          if (ss){
            try{
              if (!subId || ss.getId() !== subId){
                staffTargets.push({ account:String(account).trim(), ss });
              }else{
                Logger.log('[VAR writeback] researchBook_ resolved to SUBMASTER, skip');
              }
            }catch(e){
              Logger.log('[VAR writeback] researchBook_ id check err: '+e);
            }
          }
        }
      }catch(e){
        Logger.log('[VAR writeback] researchBook_ err: '+e);
      }
    }

     
    if (!staffTargets.length){
      const shMs = masterSs.getSheetByName('M_STAFFS');
      if (shMs){
        const A = shMs.getDataRange().getValues();
        if (A.length > 1){
          const H = A[0].map(String);
          const iAcc = H.indexOf('アカウント');
          const iId  = H.indexOf('ブックID');
          const iSt  = H.indexOf('ステータス');

          for (let r=1; r<A.length; r++){
            const row = A[r];
            const acc = String(row[iAcc]||'').trim();
            const id  = String(row[iId ]||'').trim();
            const st  = String(row[iSt ]||'').trim().toLowerCase();
            if (!id) continue;
            if (st && st !== 'active') continue;

            try{
              const ss = SpreadsheetApp.openById(id);
              if (ss && (!subId || ss.getId() !== subId)){
                staffTargets.push({ account: acc, ss });
              }
            }catch(e){
              Logger.log('[VAR writeback] open staff book err: '+e);
            }
          }
        }
      }
    }

    if (!staffTargets.length){
      Logger.log('[VAR writeback] no staff books found');
      return false;
    }

    let totalHit = 0;

    staffTargets.forEach(tgt => {
      try{
        const ss = tgt.ss;
        if (!ss) return;

         
        let sh = ss.getSheetByName('リサーチ（自社管理）');
        if (!sh){
          const candidates = ['リサーチ','Research','リサーチシート'];
          for (const n of candidates){
            sh = ss.getSheetByName(n);
            if (sh) break;
          }
        }
        if (!sh){
           
          const sheets = ss.getSheets();
          sh = sheets.find(s => /リサーチ|research/i.test(String(s.getName()||''))) || null;
        }
        if (!sh) return;  

        const lastRow = sh.getLastRow();
        const lastCol = sh.getLastColumn();
        if (lastRow < 2 || lastCol < 1) return;

         
        const H = sh.getRange(1,1,1,lastCol).getValues()[0].map(h => String(h||'').trim());

         
        const skuHeaderCandidates = ['OurSKU','単品SKU','SKU（自社管理）','SKU','ourSku','our_sku'];
        let iSku = -1;
        for (const name of skuHeaderCandidates){
          const idx = H.indexOf(name);
          if (idx >= 0){
            iSku = idx;
            break;
          }
        }
        if (iSku < 0){
           
          iSku = H.length;
          sh.insertColumnAfter(H.length);
          sh.getRange(1, iSku+1).setValue('OurSKU');
        }

         
        let iVar = H.indexOf('バリエーションSKU');
        if (iVar < 0){
           
          iVar = iSku + 1;
          sh.insertColumnAfter(iSku+1);
          sh.getRange(1, iVar+1).setValue('バリエーションSKU');
        }

        const W = sh.getLastColumn();
        const data = sh.getRange(2,1,lastRow-1,W).getValues();

         
        const varCol = [];
        for (let r=0; r<data.length; r++){
          varCol.push(data[r][iVar]);
        }

        let hit = 0;

        for (let r=0; r<data.length; r++){
          const row = data[r];
          const skuCell = String(row[iSku] || '').trim();
          if (!skuCell) continue;
          if (!childSet.has(skuCell)) continue;

          if (String(varCol[r]||'').trim() !== parent){
            varCol[r] = parent;
            hit++;
          }
        }

        if (hit > 0){
           
          sh.getRange(2, iVar+1, data.length, 1).setValues(varCol.map(v => [v]));
          try{
            sh.getDataRange().setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
          }catch(_){}
        }

        totalHit += hit;
        Logger.log('[VAR writeback] staff='+tgt.account+' hit='+hit);

      }catch(e){
        Logger.log('[VAR writeback] per-staff err: '+e);
      }
    });

    Logger.log('[VAR writeback] totalHit='+totalHit);
    return totalHit > 0;

  }catch(e){
    Logger.log('[VAR writeback] fatal err: '+e);
    return false;
  }
}
function researchBook_(account){
  try{
    const ss = book_();
    const sh = ss.getSheetByName('M_STAFFS'); if (!sh) return ss;
    const A  = sh.getDataRange().getValues(); if (A.length<2) return ss;
    const H  = A[0].map(String);
    const iAcc = H.indexOf('アカウント'), iId = H.indexOf('ブックID'), iSt = H.indexOf('ステータス');
    for (let r=1; r<A.length; r++){
      const acc = String(A[r][iAcc]||'').trim();
      const id  = String(A[r][iId ]||'').trim();
      const st  = String(A[r][iSt ]||'').trim().toLowerCase();
      if (acc === String(account||'').trim() && id && (st==='' || st==='active')){
        try{ return SpreadsheetApp.openById(id); }catch(_){ break; }
      }
    }
    return ss;
  }catch(e){
    Logger.log('[researchBook_] err: '+e);
    return book_();
  }
}
function IMG_updateVariationPayAndColor_(parentSku, childSkus){
      return { ok:true, updated:0, skippedLegacyOverwrite:true };
    }
function IMG_routeVariationGroup_(parentSku, childSkus, opt){
  opt = opt || {};

  const children = Array.isArray(childSkus)
    ? childSkus.map(s => String(s || '').trim()).filter(Boolean)
    : [];

  if (!parentSku || !children.length){
    return {
      ok: false,
      written: 0,
      error: 'no parent or children'
    };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try{
    const sh = IMG_WAIT_getSheet_();
    const routeKey = 'VAR__' + String(parentSku).trim();

    if (IMG_WAIT_routeKeyExists_(sh, routeKey + '__0')){
      return {
        ok: true,
        skipped: true,
        reason: 'バリエーションは待機リストへ登録済み',
        routeKey: routeKey,
        written: 0
      };
    }

    const parentInfo = IMG_getMasterInfoBySku_(children[0]) || {};

    const parentFolderUrl = IMG_createImageFolderUrl_(
      parentSku,
      opt.compTitle || parentInfo.title || parentSku
    );

    const variationAddCount = Math.max(0, children.length - 1);

    let written = 0;
    let globalIndex = 0;
    let lastRowNo = 0;
    const results = [];

    children.forEach((sku, childIndex) => {
      let rows =
        IMG_makeVariationOutsourceRows_(
          sku,
          parentSku,
          childIndex === 0,
          opt
        ) || [];

      if (!Array.isArray(rows) || !rows.length){
        rows = [{
          sku: sku,
          qty: 1,
          role: childIndex === 0 ? '親' : 'バリエ',
          jan: '',
          account: '',
          title: '',
          supplierUrl: '',
          color: '',
          size: '',
          variation: ''
        }];
      }

      rows.forEach((it, partIndex) => {
        it = it || {};

        const isParent =
          childIndex === 0 && partIndex === 0;

        const variationType =
          it.role === 'セット商品（親）'
            ? 'セット商品（親）'
            : it.role === 'セット商品（子）'
              ? 'セット商品（子）'
              : it.role === '資材（バリエ親）'
                ? '資材（バリエ親）'
                : it.role === '資材（バリエ子）'
                  ? '資材（バリエ子）'
                  : it.role === '資材'
                    ? '資材'
                    : it.role === '親'
                  ? '親'
                  : it.role === 'バリエ'
                    ? 'バリエ'
                    : (isParent ? '親' : 'バリエ');

        const isSetChildRow =
          variationType === '本体' ||
          variationType === '付属';

         
        const isSetMainRow =
          /-SET-/i.test(String(it.sku || '')) &&
          variationType === 'バリエ';

         
        const isSetTitleRow =
          variationType === 'セット商品（親）' ||
          variationType === 'セット商品（子）';
        const basePay = isParent
          ? PAY_CONFIG.IMAGE_BASE_PAY
          : (isSetTitleRow ? 30 : 0);
         
        const addPay = !/-SET-/i.test(String(sku || '')) && !isParent && partIndex === 0
          ? PAY_CONFIG.IMAGE_VARIATION_ADD_PAY
          : 0;

         
         
        const supplierInfo =
  it.sku
    ? (IMG_getSupplierInfoBySku_(it.sku) || {})
    : {};

const supplierUrlRaw = String(
  it.supplierUrl ||
  supplierInfo.supplierUrl ||
  ''
).trim();

const supplierUrl =
  isSetTitleRow
    ? ''
    : (/^https?:\/\//i.test(supplierUrlRaw) ? supplierUrlRaw : '');

        const color =
          isSetMainRow
            ? ''
            : (
                it.color ||
                opt.color ||
                ''
              );

        const size =
          isSetMainRow
            ? ''
            : (
                it.size ||
                opt.size ||
                ''
              );

        const rowObj = {
           
          '作業ステータス':
            isParent ? '未配布' : '',
          '担当者': '',
          '提出日': '',
          '納期日': '',

          'UID（OurSKU）': it.sku || sku,
          'JAN': it.jan || '',
          'バリエーションSKU': parentSku,

          'ブランド名':
            it.account || parentInfo.account || '',
          '競合URL': IMG_cleanAmazonUrl_(
            opt.compUrl ||
            it.compUrl ||
            parentInfo.compUrl ||
            ''
          ),
           
          '競合タイトル':
            (
              opt.variationMetaMap &&
              opt.variationMetaMap[String(sku || '').trim()] &&
              opt.variationMetaMap[String(sku || '').trim()].title
            ) ||
            it.compTitle ||
            opt.compTitle ||
            '',
          '商品タイトル': '',

          '競合との違い':
            opt.diff || it.diff || '',
          'バリエーション':
            it.variation || opt.variationText || '',
          'NG事項':
            opt.ng || it.ng || '',

          '仕入先': '',
          '仕入先URL①': supplierUrl,
          '仕入先URL②': '',

          '色(1688表記)': color,
          'サイズ(1688表記)': size,

          '商品サイズ':
            isSetMainRow
              ? ''
              : (opt.productSize || it.productSize || ''),
          'パッケージサイズ':
            isSetMainRow
              ? ''
              : (opt.packageSize || it.packageSize || ''),

          '構成数量':
            /-SET-/i.test(String(it.sku || ''))
              ? ''
              : (it.qty || ''),

          'オプション': opt.option || '',
          'ラクマート備考': opt.rakumartMemo || '',

          'セットキー':
            /-SET-/i.test(String(sku || ''))
              ? sku
              : '',
          '構成役割': it.role || variationType,

          '完成画像フォルダ':
            isParent ? parentFolderUrl : '',

          'バリエーション親SKU': parentSku,
          'バリエーション区分': variationType,
           
          'バリエーション追加数': addPay > 0 ? 1 : 0,

          '基本単価': basePay,
          '追加料金': addPay,
          '合計報酬': basePay + addPay,

          '商品画像構成（7枚）':
            isParent
              ? '全画像作成'
              : (
                  partIndex === 0
                    ? '表紙差し替え + バリエ画像のみ作成'
                    : 'セット構成確認用'
                ),
          'A+構成（6枚）':
            isParent
              ? 'A+画像作成'
              : (
                  partIndex === 0
                    ? 'A+は親と共通。必要時のみ差し替え'
                    : ''
                ),

          '画像完了':
            isSetChildRow ? '' : false,
          '文章完了':
            isSetChildRow ? '' : false,
          '画像送信': '',

          '送信元ブックID': opt.sourceBookId || '',
          '送信元シート名': opt.sourceSheetName || '',
          '送信元行番号': opt.sourceRow || '',
          '戻し済み': false,

          '集計キー': parentSku,
          '振分キー': routeKey + '__' + globalIndex,
          '集計済み': false,
          '集計日時': '',
          '完了日': '',
          'メモ': ''
        };

        lastRowNo = IMG_WAIT_append_(sh, rowObj);

 
 
 
let bg = childIndex === 0 ? '#d9ead3' : '#d9eaf7';

if (bg){
  sh.getRange(
    lastRowNo,
    1,
    1,
    sh.getLastColumn()
  ).setBackground(bg);
}

results.push({
          sku: it.sku || sku,
          parentChildSku: sku,
          rowNo: lastRowNo,
          variationType: variationType
        });

        written++;
        globalIndex++;
      });
    });

    SpreadsheetApp.flush();

    return {
      ok: true,
      waiting: true,
      assignedTo: '',
      deadlineDate: '',
      routeKey: routeKey,
      rowNo: lastRowNo,
      written: written,
      rows: results
    };

  }finally{
    lock.releaseLock();
  }
}
function IMG_getMasterInfoBySku_(sku){
  const cleanSku = String(sku || '')
    .replace(/×.*$/, '')
    .trim();

  if (!cleanSku) return null;

   
  const sup = IMG_getSupplierInfoBySku_(cleanSku) || {
    supplierUrl: '',
    color: '',
    size: ''
  };

  const sh = ensureSheet_(SHEETS.MASTER, MASTER_HEADER);
  const values = sh.getDataRange().getValues();

  if (values.length < 2){
    return (
      sup.supplierUrl || sup.color || sup.size
        ? {
            ourSku: cleanSku,
            jan: '',
            title: '',
            account: '',
            supplierUrl: sup.supplierUrl || '',
            color: sup.color || '',
            size: sup.size || '',
            variation: '',
            setQty: 1,
            rakumartMemo: '',
            compSku: ''
          }
        : null
    );
  }

  const H = values[0].map(v => String(v || '').trim());
  const idx = name => H.indexOf(name);

  const iOur = idx('OurSKU');
  const iJan = idx('JAN');
  const iTitle = idx('タイトル');
  const iAccount = idx('アカウント');
  const iSupplierUrl = idx('仕入先URL');
  const iColor = idx('色');
  const iSize = idx('サイズ');
  const iVariation = idx('バリエーション');
  const iSetQty = idx('構成数量');
  const iRakumartMemo = idx('ラクマート備考');
  const iCompSku = idx('構成SKU');

  for (let r = 1; r < values.length; r++){
    const row = values[r];

    const rowSku =
      iOur >= 0
        ? String(row[iOur] || '').replace(/×.*$/, '').trim()
        : '';

    if (rowSku !== cleanSku) continue;

    return {
      ourSku: cleanSku,

      jan:
        iJan >= 0
          ? String(row[iJan] || '').trim()
          : '',

      title:
        iTitle >= 0
          ? String(row[iTitle] || '').trim()
          : '',

      account:
        iAccount >= 0
          ? String(row[iAccount] || '').trim()
          : '',

      supplierUrl:
        (
          iSupplierUrl >= 0
            ? String(row[iSupplierUrl] || '').trim()
            : ''
        ) ||
        sup.supplierUrl ||
        '',

      color:
        (
          iColor >= 0
            ? String(row[iColor] || '').trim()
            : ''
        ) ||
        sup.color ||
        '',

      size:
        (
          iSize >= 0
            ? String(row[iSize] || '').trim()
            : ''
        ) ||
        sup.size ||
        '',

      variation:
        iVariation >= 0
          ? String(row[iVariation] || '').trim()
          : '',

      setQty:
        iSetQty >= 0
          ? _normQty_(row[iSetQty], 1)
          : 1,

      rakumartMemo:
        iRakumartMemo >= 0
          ? String(row[iRakumartMemo] || '').trim()
          : '',

      compSku:
        iCompSku >= 0
          ? String(row[iCompSku] || '').trim()
          : ''
    };
  }

   
  if (sup.supplierUrl || sup.color || sup.size){
    return {
      ourSku: cleanSku,
      jan: '',
      title: '',
      account: '',
      supplierUrl: sup.supplierUrl || '',
      color: sup.color || '',
      size: sup.size || '',
      variation: sup.color || sup.size || '',
      setQty: 1,
      rakumartMemo: '',
      compSku: ''
    };
  }

  return null;
}
function IMG_makeVariationOutsourceRows_(sku, parentSku, isMainBase, opt){
  opt = opt || {};

  const info = IMG_getMasterInfoBySku_(sku) || {};
  const isSet = /-SET-/i.test(String(sku || ''));

   
   
  const variationMap =
    (opt.variationTextMap && typeof opt.variationTextMap === 'object')
      ? opt.variationTextMap
      : {};

  const metaMap =
    (opt.variationMetaMap && typeof opt.variationMetaMap === 'object')
      ? opt.variationMetaMap
      : {};
  const setMeta = metaMap[String(sku || '').trim()] || {};

  const baseVariation =
    String(
      setMeta.variation ||
      variationMap[String(sku || '').trim()] ||
      info.variation ||
      ''
    ).trim();

   
   
  const baseCompTitle =
    String(setMeta.title || '').trim();

   
  if (isSet) {
   const parts = IMG_getSetComponentsSafe_(sku);

     
     
     
     
    const setRow = {
      sku,
      qty: '',
      role: isMainBase ? 'セット商品（親）' : 'セット商品（子）',
      jan: info.jan || '',
      account: info.account || '',
      title: info.title || '',
      supplierUrl: info.supplierUrl || '',
      color: info.color || '',
      size: info.size || '',
      variation: baseVariation,
      compUrl: info.compUrl || '',
      compTitle: baseCompTitle || info.compTitle || info.title || ''
    };

    const sourceParts =
      Array.isArray(setMeta.parts) ? setMeta.parts : [];

    const partRows = parts.map((p, idx) => {
      const src = sourceParts[idx] || {};
      return {
        ...p,
         
        role: isMainBase ? '資材（バリエ親）' : '資材（バリエ子）',
         
        supplierUrl: src.supplierUrl || p.supplierUrl || '',
        supplierUrl2: src.supplierUrl2 || '',
        color: src.color || p.color || '',
        size: src.size || p.size || '',
        qty: src.qty || p.qty || 1,
        variation: baseVariation,
        compUrl: info.compUrl || '',
        compTitle: baseCompTitle || info.compTitle || info.title || ''
      };
    });

    return [setRow, ...partRows];
  }

   
  return [{
    sku,
    qty: _normQty_(info.setQty, 1),
    role: isMainBase ? '親' : 'バリエ',
    jan: info.jan || '',
    account: info.account || '',
    title: info.title || '',
    supplierUrl: info.supplierUrl || '',
    color: info.color || '',
    size: info.size || '',
    variation: baseVariation,
    compUrl: info.compUrl || '',
    compTitle: baseCompTitle || info.compTitle || info.title || ''
  }];
}
function SUPPORT_routeVariationGroup_(parentSku, childSkus, opt){
  opt = opt || {};

  const children = Array.isArray(childSkus)
    ? childSkus.map(s => String(s || '').trim()).filter(Boolean)
    : [];

  if (!parentSku || !children.length){
    return {
      ok: false,
      written: 0,
      error: 'no parent or children'
    };
  }

  const sh = SUPPORT_ensureSheet_();
  let written = 0;

  children.forEach((sku, index) => {

    const rows = IMG_makeVariationOutsourceRows_(
      sku,
      parentSku,
      index === 0,
      opt
    );

    const isSetSku = /-SET-/i.test(String(sku || ''));

    rows.forEach((it, subIndex) => {

      it = it || {};

       
       
       

      const isFirstSet = index === 0;
      const isTitleRow = subIndex === 0;
      const isParent = index === 0 && subIndex === 0;

      let role = String(it.role || '').trim();
      let variationType = '';

      let isSetMainRow = false;
      let isSetChildRow = false;

      let basePay = 0;


       
       
       

      if (isSetSku){

        isSetMainRow = isTitleRow;
        isSetChildRow = !isTitleRow;

        if (isFirstSet){

          if (isTitleRow){
             
            role = 'セット商品（親）';
            variationType = '親';
            basePay = 30;
          }else{
             
            role = '資材（バリエ親）';
            variationType = '';
            basePay = 0;
          }

        }else{

          if (isTitleRow){
             
            role = 'セット商品（子）';
            variationType = 'バリエ';
            basePay = 5;
          }else{
             
            role = '資材（バリエ子）';
            variationType = '';
            basePay = 0;
          }

        }

      }

       
       
       
       

      else{

        variationType =
          role === '親'
            ? '親'
            : role === 'バリエ'
              ? 'バリエ'
              : (isParent ? '親' : 'バリエ');

        if (!role){
          role = variationType;
        }

        basePay = isParent ? PAY_CONFIG.SUPPORT_SINGLE_PAY : 0;
      }


       
      const addPay = !isSetSku && !isParent && isTitleRow
        ? 5
        : 0;
      const totalPay = basePay + addPay;


       
       
       
       

      const supplierUrlRaw =
        String(it.supplierUrl || '').trim();

      const supplierUrl =
        isSetSku && isTitleRow
          ? ''
          : (
              /^https?:\/\//i.test(supplierUrlRaw)
                ? supplierUrlRaw
                : ''
            );


       
       
       
       

      const color =
        isSetSku && isTitleRow
          ? ''
          : (it.color || opt.color || '');

      const size =
        isSetSku && isTitleRow
          ? ''
          : (it.size || opt.size || '');


       
       
       
       

      const materialSku =
        isSetSku && !isTitleRow
          ? (it.sku || '')
          : '';


       
       
       

      const rowNo = SUPPORT_appendByHeader_(sh, {

        '作業ステータス':
          isParent ? '未着手' : '',

        'UID（OurSKU）':
          it.sku || sku,

        'JAN':
          it.jan || '',

        'バリエーションSKU':
          parentSku,

        'ブランド名':
  String(it.account || '')
    .replace('HAPPYSUGAR', 'HAPPY SUGAR')
    .replace('SunnyGlow', 'Sunny Glow'),

        '競合URL':
          IMG_cleanAmazonUrl_(opt.compUrl || ''),

         
        '競合タイトル':
          (
            opt.variationMetaMap &&
            opt.variationMetaMap[String(sku || '').trim()] &&
            opt.variationMetaMap[String(sku || '').trim()].title
          ) ||
          it.compTitle ||
          opt.compTitle ||
          '',

        '商品タイトル': '',

        '商品サイズ':
          isSetSku && isTitleRow
            ? ''
            : (opt.productSize || it.productSize || ''),

        'パッケージサイズ':
          isSetSku && isTitleRow
            ? ''
            : (opt.packageSize || it.packageSize || ''),

        '競合との違い':
          opt.diff || it.diff || '',

        'バリエーション':
          String(it.variation || '').trim(),

        'NG事項':
          opt.ng || it.ng || '',

        '仕入先URL①':
          supplierUrl,

        '色(1688表記)':
          color,

        'サイズ(1688表記)':
          size,

         
        'バリエーション区分':
          variationType,

        '構成数量':
          isSetSku && isTitleRow
            ? ''
            : (it.qty || ''),

        'セットキー':
          isSetSku ? sku : '',

         
        '構成役割':
          role,

         
        '資材SKU':
          materialSku,

        '構成SKU': '',
        '構成数量(一括)': '',

         
        '基本単価':
          basePay,

        '追加料金':
          addPay,

        '合計報酬':
          totalPay,

         
        '画像完了':
          isSetChildRow ? '' : false,

        '文章完了':
          isSetChildRow ? '' : false,

        '画像修正取込済み':
          isSetChildRow ? '' : false,

        '戻し済み':
          isSetChildRow ? '' : false,

        '送信元ブックID':
          opt.sourceBookId || '',

        '送信元シート名':
          opt.sourceSheetName || '',

        '送信元行番号':
          opt.sourceRow || ''
      });


       
       
       
       
       

      const actualRowNo =
        SUPPORT_finalizeStatusCell_(
          sh,
          rowNo,
          it.sku || sku,
          isParent
        );


       
       
       
       

      if (!isParent){

        const supportHeader =
          sh.getRange(
            1,
            1,
            1,
            sh.getLastColumn()
          )
          .getValues()[0]
          .map(v => String(v || '').trim());

        const productTitleCol =
          supportHeader.indexOf('商品タイトル') + 1;

        if (productTitleCol > 0){
          sh.getRange(
            actualRowNo,
            productTitleCol
          ).clearContent();
        }
      }


       
       
       
       
       
       

      const bg =
        index === 0
          ? '#d9ead3'
          : '#d9eaf7';

      sh.getRange(
        actualRowNo,
        1,
        1,
        sh.getLastColumn()
      ).setBackground(bg);


      written++;
    });
  });


  SpreadsheetApp.flush();

  return {
    ok: true,
    written: written
  };
}
return {newProductSubmit_,batchNewProductSubmit_,var_adopt_sets_};
}
