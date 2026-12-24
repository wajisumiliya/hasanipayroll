import hashlib,hmac,http.client,json,ssl,tempfile,threading,unittest,uuid
from pathlib import Path
from local_hq import Lab,Rejected,Server,certificate,private_ip
class Tests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.t=1798070400.0;self.lab=Lab(Path(self.tmp.name)/'test.sqlite3',lambda:self.t);self.lab.enroll({'employee':'TEST-001','pin':'792461','card':'01020304'})
 def tearDown(self):self.tmp.cleanup()
 def data(self,**kw):return {'employee':'TEST-001','pin':'792461','card':'01020304','method':'PIN','kind':'MAIN','request':str(uuid.uuid4()),**kw}
 def test_timeline(self):
  a=self.data();self.assertEqual(self.lab.punch(a,'ANDROID')['action'],'MAIN IN');self.assertEqual(self.lab.punch(a,'ANDROID')['action'],'MAIN IN')
  with self.assertRaises(Rejected):self.lab.punch(self.data(kind='BREAK'),'ANDROID')
  self.t+=31;self.assertEqual(self.lab.punch(self.data(kind='BREAK'),'ANDROID')['action'],'MORNING BREAK START')
  self.t+=31
  with self.assertRaises(Rejected):self.lab.punch(self.data(),'ANDROID')
  self.assertEqual(self.lab.punch(self.data(kind='BREAK'),'ANDROID')['action'],'MORNING BREAK END')
  self.t+=31;self.assertEqual(self.lab.punch(self.data(),'ANDROID')['action'],'MAIN OUT');self.assertEqual(len(self.lab.dashboard()['punches']),4)
 def test_lock_and_card(self):
  for _ in range(5):
   with self.assertRaises(Rejected):self.lab.punch(self.data(method='NFC_PIN',card='01020305'),'ANDROID')
  with self.assertRaises(Rejected) as e:self.lab.punch(self.data(),'ANDROID')
  self.assertEqual(e.exception.status,429);self.t+=301;self.assertFalse(self.lab.punch(self.data(method='NFC_PIN'),'ANDROID')['payrollSaved'])
  self.lab.revoke({'employee':'TEST-001'})
  with self.assertRaises(Rejected):self.lab.punch(self.data(),'PC')
 def test_isolation_and_unique(self):
  with self.assertRaises(Rejected):self.lab.add({'employee':'HED2073','name':'Real','branch':'TEST'})
  self.lab.add({'employee':'TEST-002','name':'Sample Two','branch':'TEST BRANCH'})
  with self.assertRaises(Rejected):self.lab.enroll({'employee':'TEST-002','pin':'839461','card':'01020304'})
  self.lab.enroll({'employee':'TEST-002','pin':'839461'})
  self.lab.punch(self.data(),'ANDROID')
  self.assertEqual(self.lab.punch(self.data(employee='TEST-002',pin='839461'),'ANDROID')['action'],'MAIN IN')
 def test_persistence(self):
  self.lab.punch(self.data(),'PC');lab=Lab(self.lab.path,lambda:self.t);self.assertEqual(len(lab.dashboard()['punches']),1);self.assertTrue(lab.dashboard()['employees'][0]['pin'])
 def test_https_device_scope(self):
  ctx,pin=certificate('127.0.0.1',self.tmp.name);srv=Server(('127.0.0.1',0),self.lab,'dev','device');srv.tls_context=ctx
  t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
  try:
   trust=ssl.create_default_context(cafile=str(Path(self.tmp.name)/'cert.pem'))
   def req(path,auth='dev'):
    c=http.client.HTTPSConnection('127.0.0.1',srv.server_port,context=trust,timeout=3);c.connect();self.assertEqual(hashlib.sha256(c.sock.getpeercert(binary_form=True)).hexdigest(),pin)
    c.request('POST',path,json.dumps(self.data()),{'Content-Type':'application/json','Authorization':'Bearer '+auth});r=c.getresponse();body=json.loads(r.read());c.close();return r.status,body
   self.assertEqual(req('/api/enroll')[0],404);self.assertEqual(req('/api/test/punch','wrong')[0],401);code,body=req('/api/test/punch');self.assertEqual(code,200);self.assertTrue(body['testOnly']);self.assertFalse(body['payrollSaved'])
  finally:srv.shutdown();srv.server_close();t.join()
 def test_admin_host_origin_and_token(self):
  srv=Server(('127.0.0.1',0),self.lab,'admin','admin');t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
  try:
   def req(auth='admin',host=None,origin=None):
    c=http.client.HTTPConnection('127.0.0.1',srv.server_port,timeout=3);headers={'Authorization':'Bearer '+auth}
    if host:headers['Host']=host
    if origin:headers['Origin']=origin
    c.request('GET','/api/dashboard',headers=headers);r=c.getresponse();r.read();c.close();return r.status
   self.assertEqual(req(),200);self.assertEqual(req('wrong'),401);self.assertEqual(req(host='example.com'),403);self.assertEqual(req(origin='http://example.com'),403)
  finally:srv.shutdown();srv.server_close();t.join()
 def test_private_only(self):
  self.assertEqual(private_ip('192.168.1.10'),'192.168.1.10')
  for a in ('8.8.8.8','127.0.0.1','::1','169.254.1.2'):
   with self.assertRaises(ValueError):private_ip(a)
if __name__=='__main__':unittest.main()
