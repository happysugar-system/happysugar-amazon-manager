import unittest,tempfile
from pathlib import Path
from unittest.mock import patch
from evidence import parse_permit,parse_invoice,reconcile
class EvidenceTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.path=Path(self.temp.name)/'fixture.pdf';self.path.write_bytes(b'synthetic fixture')
    def tearDown(self):self.temp.cleanup()
    def read(self,fn,t):
        with patch('evidence.pdf_layout',return_value=t):return fn(self.path)
    def permit(self,ref,total='2,900'):
        return self.read(parse_permit,f'{ref}\nD 関税 ¥0\nF 消費税 ¥2,300\nA 地方消費税 ¥600\n納税額合計 ¥{total}')
    def delivery(self,tracking):
        return dict(tracking=tracking,international=10000,other=0,agency=0,sha256='fixture')
    def air(self,ref='12345678901',total='4,550'):
        return self.read(parse_invoice,f'12/1 {ref} TOKYO OSAKA\n R 輸入消費税 2,900 不\n R 立替納税手数料 1,500 課\n消費税額 ¥150\n請 求 金 額 ¥{total}')
    def test_air_deduplication(self):
        p=self.permit('123-45678901');i=self.air();r=reconcile(self.delivery('12345678901'),p,i)
        self.assertEqual(r['vat']+r['localVat']+r['agency'],4550)
    def test_air_wrong_ref(self):
        with self.assertRaises(ValueError):reconcile(self.delivery('12345678902'),self.permit('123-45678901'),self.air())
    def test_air_wrong_total(self):
        with self.assertRaises(ValueError):self.air(total='9,100')
    def test_permit_total(self):
        with self.assertRaises(ValueError):self.permit('123-45678901','2,800')
    def test_tw_bridge(self):
        p=self.permit('JBX1TW123456');i=self.read(parse_invoice,'TWOWIN INTERNATIONAL\nRW123456789 JBX1TW123456\n通関料 1 件 ¥1,818\n10%消費税 ¥182\n合計請求額 ¥2,000')
        self.assertEqual(reconcile(self.delivery('RW123456789'),p,i)['agency'],2000)
        i['keys'].append('RW987654321')
        with self.assertRaises(ValueError):reconcile(self.delivery('RW123456789'),p,i)
    def test_sea_fee_only(self):
        p=self.permit('HDRAKU123456')
        i=self.read(parse_invoice,'海源物流 HDRAKU123456\n関税: ¥0\n消費税: ¥2,300\n地方消費税: ¥600\n国際送料 ¥0\n合計金額: ¥5,900')
        self.assertEqual(reconcile(self.delivery('HDRAKU123456'),p,i)['agency'],3000)
        i['taxAlready']=2800
        with self.assertRaises(ValueError):reconcile(self.delivery('HDRAKU123456'),p,i)
    def test_unknown_format(self):
        with self.assertRaises(ValueError):self.read(parse_invoice,'請求総額 ¥7,000')
if __name__=='__main__':unittest.main()
