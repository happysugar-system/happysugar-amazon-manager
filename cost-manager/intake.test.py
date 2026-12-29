import tempfile, unittest
from pathlib import Path
from intake import inspect_paths
import openpyxl, fitz
class TestIntake(unittest.TestCase):
    def test_rakumart_excel_and_pdf(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)
            w=openpyxl.Workbook();s=w.active
            s.append(['配送依頼書：TEST-P','合計出荷数']);s.append(['DOWNLOAD：2026-12-25',442]);s.append(['配送依頼書','配送依頼書NO','注文番号','商品番号','購入数','出荷数','単価（元）','商品コード']);s.append(['TEST-P',1,'TEST-O',7,30,30,9.5,'TEST-ASIN'])
            w.save(p/'test.xlsx')
            f=fitz.open();page=f.new_page();page.insert_text((50,60),'Test PDF');f.save(p/'test.pdf');f.close()
            data=inspect_paths([p/'test.xlsx',p/'test.xlsx',p/'test.pdf'])['sourceCandidates']
            self.assertEqual(len(data),2);self.assertEqual(data[0]['rowCount'],1);self.assertEqual(data[0]['kind'],'配送依頼書・出荷明細');self.assertTrue(all(x['status']=='要確認' for x in data))
    def test_orders_csv(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'orders.csv';p.write_text('アカウント,注文番号,発注数量,単価(元)\nAkaaka,TEST,5,2\n',encoding='utf-8')
            self.assertEqual(inspect_paths([p])['sourceCandidates'][0]['kind'],'発注明細')
if __name__=='__main__':unittest.main()
