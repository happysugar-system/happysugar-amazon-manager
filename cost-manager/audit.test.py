import unittest
from audit import inspect_case,key
class AuditTest(unittest.TestCase):
    def setUp(self):
        self.d=dict(tracking='HDRAKU123',international=100,agency=0,other=0,sha256='d',rows=[dict(order='O1',line='1',asin='TEST-ASIN',quantity=10,purchased=10,unit=2)])
        self.p=dict(keys=['HDRAKU123'],totalTax=100,duty=0,vat=80,localVat=20,sha256='p')
        self.i=dict(keys=['HDRAKU123'],carrier='海源物流',taxAlready=100,freight=0,agency=30,sha256='i')
        self.r=dict(asin='TEST-ASIN',quantity=10,unit=2)
        self.k=key('Akaaka','O1','1')
    def inspect(self,o=None,l=None):
        return inspect_case('Akaaka',self.d,self.p,self.i,o or {},l or {})
    def test_original(self):
        x=self.inspect({self.k:[self.r]});self.assertEqual(x['counts']['original'],1);self.assertEqual(x['status'],'要確認');self.assertEqual(x['costs']['agency'],30)
    def test_legacy_never_original(self):
        x=self.inspect(l={self.k:[self.r]});self.assertEqual(x['counts']['legacyOnly'],1);self.assertNotIn('original',x['counts'])
    def test_missing(self):self.assertEqual(self.inspect()['counts']['missing'],1)
    def test_wrong_store(self):self.assertEqual(self.inspect({key('HAPPYSUGAR','O1','1'):[self.r]})['counts']['missing'],1)
    def test_multiple_original(self):self.assertEqual(self.inspect({self.k:[self.r,self.r]})['counts']['conflict'],1)
    def test_mismatch(self):
        x=self.inspect({self.k:[dict(asin='OTHER',quantity=20,unit=3)]})
        for k in ['asinMismatch','quantityMismatch','unitMismatch']:self.assertEqual(x['counts'][k],1)
    def test_unlabelled_component_requires_group_evidence(self):
        self.d['rows'][0]['asin']=''
        x=self.inspect({self.k:[dict(self.r,asin='')]})
        self.assertEqual(x['counts']['asinMissing'],1)
        self.assertNotIn('asinMismatch',x['counts'])
        self.assertEqual(x['status'],'要確認')
    def test_duplicate_delivery(self):
        self.d['rows']*=2;self.assertEqual(self.inspect({self.k:[self.r]})['counts']['duplicate'],1)
if __name__=='__main__':unittest.main()
