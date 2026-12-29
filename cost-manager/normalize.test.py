import unittest
from decimal import Decimal as D
from normalize import actual_fees,group_rows,apportioned
class NormalizeTest(unittest.TestCase):
    def test_full_charge_partial_purchase(self):
        values,spread=actual_fees([{'quantity':3,'option':10},{'quantity':2,'option':10}],'option',D(10),10)
        self.assertEqual(values,[D(3),D(2)]);self.assertTrue(spread)
    def test_actual_settlement_fee_not_estimate(self):
        values,spread=actual_fees([{'quantity':3,'option':4.2}],'option',D(10),10)
        self.assertEqual(values,[D('4.2')]);self.assertFalse(spread)
    def test_conflicting_full_charge(self):
        with self.assertRaises(ValueError):actual_fees([{'quantity':3,'option':10},{'quantity':2,'option':8}],'option',D(10),10)
    def test_duplicate_fee_estimate_cap(self):
        with self.assertRaises(ValueError):actual_fees([{'quantity':3,'option':6},{'quantity':2,'option':6}],'option',D(10),10)
    def test_largest_remainder(self):
        self.assertEqual(apportioned(D('0.05'),[1,1,1]),[D('0.02'),D('0.02'),D('0.01')])
    def test_pack_override_only_if_corroborated(self):
        row=dict(account='Akaaka',asin='TEST-ASIN',order='O1',line='1',remark='4個1組',quantity=12,options='商品ラベル貼り付け * 3 (0.80元/点)',label='TEST-FNSKU')
        master=[{'アカウント':'Akaaka','ASIN':'TEST-ASIN','OurSKU':'TEST-SALE','構成SKU':'TEST-PART','構成数量':'1'}]
        errors=[];notes=[];out=group_rows([row],master,errors,notes);self.assertEqual(out[0][1],[('TEST-PART',4)]);self.assertFalse(errors);self.assertTrue(notes);self.assertEqual(master[0]['構成数量'],'1')
        errors=[];out=group_rows([dict(row,options='商品ラベル貼り付け * 2 (0.80元/点)')],master,errors,[]);self.assertTrue(errors);self.assertFalse(out)
    def test_mixed_set_attribute_mapping(self):
        master=[{'アカウント':'Akaaka','ASIN':'TEST-SET','OurSKU':'SALE','構成SKU':'P1,P2','構成数量':'1,1'},
                {'アカウント':'Akaaka','ASIN':'','OurSKU':'P1','色':'TYPE-A'}, {'アカウント':'Akaaka','ASIN':'','OurSKU':'P2','色':'TYPE-B'}]
        r=dict(account='Akaaka',asin='TEST-SET',order='O',line='1',attribute='規格:TYPE-B',remark='組合',quantity=10)
        child=dict(r,asin='',line='2',attribute='規格:TYPE-A',remark='')
        errors=[];out=group_rows([r,child],master,errors,[]);self.assertFalse(errors);self.assertEqual([p[0] for _,p in out[0][2]],['P2','P1'])
        errors=[];self.assertFalse(group_rows([r,dict(child,attribute='不明')],master,errors,[]));self.assertTrue(errors)
if __name__=='__main__':unittest.main()
