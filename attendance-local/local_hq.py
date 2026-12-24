"""V5.2 isolated synthetic attendance lab. No payroll connections."""
import argparse, datetime as dt, hashlib, hmac, ipaddress, json, os, re, secrets, socket, sqlite3, ssl, sys, tempfile, threading, time, uuid, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from contextlib import contextmanager
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID

HERE=Path(getattr(sys,'_MEIPASS',Path(__file__).parent))
MYT=dt.timezone(dt.timedelta(hours=8))
ID=re.compile(r'TEST-[A-Z0-9-]{1,25}\Z')
PIN=re.compile(r'[0-9]{6,8}\Z')
CARD=re.compile(r'(?:[0-9a-fA-F]{2}){4,10}\Z')
class Rejected(Exception):
    def __init__(self,status,msg):self.status=status;super().__init__(msg)

def private_ip(value):
    a=ipaddress.ip_address(value)
    if a.version!=4 or not any(a in ipaddress.ip_network(n) for n in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')):
        raise ValueError('Use a private Wi-Fi IPv4 address.')
    return str(a)

def default_ip():
    try:
        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as s:
            s.connect(('192.168.255.254',9));return private_ip(s.getsockname()[0])
    except (OSError,ValueError):return None

def check_pin(value):
    if not isinstance(value,str) or not PIN.fullmatch(value) or len(set(value))==1 or value in ('123456','1234567','12345678','654321','87654321','012345','123123'):
        raise Rejected(400,'Use a non-obvious 6–8 digit test PIN.')
def derive(pin,salt):
    return hashlib.scrypt(pin.encode(),salt=salt,n=16384,r=8,p=1,dklen=32)
def card_hash(key,card):
    if not isinstance(card,str) or not CARD.fullmatch(card):raise Rejected(400,'Test card UID must be 8–20 hexadecimal characters.')
    return hmac.digest(key,card.upper().encode(),'sha256')
def stamp(now):return dt.datetime.fromtimestamp(now,MYT)

class Lab:
    def __init__(self,path,clock=time.time):
        self.path=Path(path);self.clock=clock;self.lock=threading.RLock()
        self.path.parent.mkdir(parents=True,exist_ok=True)
        with self.connect() as c:
            c.executescript("""
            CREATE TABLE IF NOT EXISTS secret (id INTEGER PRIMARY KEY CHECK(id=1),key BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS employee (id TEXT PRIMARY KEY,name TEXT NOT NULL,branch TEXT NOT NULL,salt BLOB,verifier BLOB,card BLOB UNIQUE,failures INTEGER DEFAULT 0,locked REAL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS punch (id INTEGER PRIMARY KEY AUTOINCREMENT,employee TEXT NOT NULL REFERENCES employee(id),day TEXT NOT NULL,at REAL NOT NULL,action TEXT NOT NULL,method TEXT NOT NULL,request TEXT UNIQUE NOT NULL);
            """)
            c.execute('INSERT OR IGNORE INTO secret VALUES(1,?)',(secrets.token_bytes(32),))
            c.execute('INSERT OR IGNORE INTO employee(id,name,branch) VALUES(?,?,?)',('TEST-001','Sample Employee','TEST BRANCH'))
    @contextmanager
    def connect(self):
        c=sqlite3.connect(self.path,timeout=5)
        try:
            c.row_factory=sqlite3.Row
            c.execute('PRAGMA foreign_keys=ON')
            with c:
                yield c
        finally:
            c.close()
    def dashboard(self):
        with self.lock,self.connect() as c:
            rows=c.execute('SELECT id,name,branch,verifier IS NOT NULL AS pin,card IS NOT NULL AS nfc,locked FROM employee ORDER BY branch,id').fetchall()
            punches=c.execute('SELECT p.employee,e.name,p.day,p.at,p.action,p.method FROM punch p JOIN employee e ON e.id=p.employee ORDER BY p.id DESC LIMIT 100').fetchall()
            return {'employees':[{'id':r['id'],'name':r['name'],'branch':r['branch'],'pin':bool(r['pin']),'nfc':bool(r['nfc']),'locked':r['locked']>self.clock()} for r in rows],
                    'punches':[{'employee':r['employee'],'name':r['name'],'day':r['day'],'time':stamp(r['at']).strftime('%H:%M:%S'),'action':r['action'],'method':r['method']} for r in punches]}
    def add(self,b):
        i=b.get('employee');n=b.get('name');branch=b.get('branch')
        if not isinstance(i,str) or not ID.fullmatch(i) or not isinstance(n,str) or not 1<=len(n.strip())<=70 or not isinstance(branch,str) or not branch.startswith('TEST') or not 1<=len(branch.strip())<=40:raise Rejected(400,'Use only synthetic TEST- IDs and TEST branches.')
        try:
            with self.lock,self.connect() as c:c.execute('INSERT INTO employee(id,name,branch) VALUES(?,?,?)',(i,n.strip(),branch.strip()))
        except sqlite3.IntegrityError:raise Rejected(409,'Employee ID already exists.')
    def enroll(self,b):
        pin=b.get('pin');check_pin(pin);card=b.get('card','');salt=secrets.token_bytes(16);verifier=derive(pin,salt)
        try:
            with self.lock,self.connect() as c:
                key=c.execute('SELECT key FROM secret WHERE id=1').fetchone()[0]
                uid=card_hash(key,card) if card else None
                if not c.execute('UPDATE employee SET salt=?,verifier=?,card=?,failures=0,locked=0 WHERE id=?',(salt,verifier,uid,b.get('employee'))).rowcount:raise Rejected(404,'Test employee not found.')
        except sqlite3.IntegrityError:raise Rejected(409,'Test card is already assigned.')
    def revoke(self,b):
        with self.lock,self.connect() as c:
            if not c.execute('UPDATE employee SET salt=NULL,verifier=NULL,card=NULL,failures=0,locked=0 WHERE id=?',(b.get('employee'),)).rowcount:raise Rejected(404,'Test employee not found.')
    def punch(self,b,source):
        employee=b.get('employee');pin=b.get('pin');method=b.get('method');kind=b.get('kind');request=b.get('request')
        if not isinstance(employee,str) or not ID.fullmatch(employee) or not isinstance(pin,str) or not PIN.fullmatch(pin) or method not in ('PIN','NFC_PIN') or kind not in ('MAIN','BREAK') or not isinstance(request,str) or not re.fullmatch(r'[0-9a-f-]{36}',request):raise Rejected(400,'Invalid test punch request.')
        now=self.clock();day=stamp(now).date().isoformat()
        with self.lock,self.connect() as c:
            c.execute('BEGIN IMMEDIATE')
            row=c.execute('SELECT * FROM employee WHERE id=?',(employee,)).fetchone()
            if row is None or row['verifier'] is None:raise Rejected(403,'Credential not accepted.')
            if row['locked']>now:raise Rejected(429,'Test PIN locked for 5 minutes.')
            ok=hmac.compare_digest(derive(pin,row['salt']),row['verifier'])
            if method=='NFC_PIN':
                key=c.execute('SELECT key FROM secret WHERE id=1').fetchone()[0]
                try:got=card_hash(key,b.get('card'))
                except Rejected:got=b''
                ok=ok and row['card'] is not None and hmac.compare_digest(row['card'],got)
            if not ok:
                failures=(0 if row['locked'] else row['failures'])+1
                c.execute('UPDATE employee SET failures=?,locked=? WHERE id=?',(failures,now+300 if failures>=5 else 0,employee));c.commit()
                raise Rejected(403,'Credential not accepted.')
            c.execute('UPDATE employee SET failures=0,locked=0 WHERE id=?',(employee,))
            prev=c.execute('SELECT * FROM punch WHERE request=?',(request,)).fetchone()
            if prev:
                if prev['employee']!=employee or prev['method']!=source+':'+method:raise Rejected(409,'Request already used.')
                return self.result(row,prev['action'],prev['at'])
            last=c.execute('SELECT at FROM punch WHERE employee=? ORDER BY id DESC LIMIT 1',(employee,)).fetchone()
            if last and now-last['at']<30:raise Rejected(409,'Recent punch. Wait 30 seconds for this employee.')
            events=[r[0] for r in c.execute('SELECT action FROM punch WHERE employee=? AND day=? ORDER BY id',(employee,day))]
            if 'MAIN OUT' in events:raise Rejected(409,'Test day already complete.')
            opened=bool(events and events[-1].endswith('BREAK START'))
            if kind=='MAIN':
                if not events:action='MAIN IN'
                elif opened:raise Rejected(409,'Finish the open test break first.')
                else:action='MAIN OUT'
            elif not events:raise Rejected(409,'Record MAIN IN first.')
            elif opened:action=events[-1].replace('START','END')
            else:
                count=sum(e.endswith('BREAK START') for e in events)
                if count>=3:raise Rejected(409,'Three test breaks already recorded.')
                action=('MORNING','AFTERNOON','EVENING')[count]+' BREAK START'
            c.execute('INSERT INTO punch(employee,day,at,action,method,request) VALUES(?,?,?,?,?,?)',(employee,day,now,action,source+':'+method,request))
            return self.result(row,action,now)
    @staticmethod
    def result(row,action,now):return {'ok':True,'testOnly':True,'employee':row['id'],'name':row['name'],'action':action,'time':stamp(now).strftime('%H:%M:%S'),'payrollSaved':False}

def certificate(ip,folder):
    key=ec.generate_private_key(ec.SECP256R1());name=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'Hasani Local Test')]);now=dt.datetime.now(dt.timezone.utc)
    cert=(x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now-dt.timedelta(minutes=5)).not_valid_after(now+dt.timedelta(days=2)).add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address(ip))]),critical=False).sign(key,hashes.SHA256()))
    cp=Path(folder)/'cert.pem';kp=Path(folder)/'key.pem';cp.write_bytes(cert.public_bytes(serialization.Encoding.PEM));kp.write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);ctx.minimum_version=ssl.TLSVersion.TLSv1_2;ctx.load_cert_chain(cp,kp)
    return ctx,cert.fingerprint(hashes.SHA256()).hex()

class Server(ThreadingHTTPServer):
    daemon_threads=True
    def __init__(self,addr,lab,token,mode,info=None):
        self.lab=lab;self.token=token;self.mode=mode;self.info=info or {};self.tls_context=None;self.limit=threading.BoundedSemaphore(8);super().__init__(addr,Handler)
    def process_request(self,request,address):
        if not self.limit.acquire(False):self.shutdown_request(request);return
        try:super().process_request(request,address)
        except Exception:self.limit.release();raise
    def process_request_thread(self,request,address):
        try:super().process_request_thread(request,address)
        finally:self.limit.release()
    def get_request(self):
        s,a=super().get_request();s.settimeout(8)
        if self.tls_context:
            try:s=self.tls_context.wrap_socket(s,server_side=True)
            except (OSError,ssl.SSLError):s.close();raise
        return s,a

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass # never log credential values
    def send(self,status,data,typ='application/json'):
        if not isinstance(data,bytes):data=json.dumps(data).encode()
        self.send_response(status);self.send_header('Content-Type',typ);self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer');self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
    def auth(self):
        if not hmac.compare_digest(self.headers.get('Authorization',''),'Bearer '+self.server.token):raise Rejected(401,'Test session required.')
        if self.server.mode=='admin':
            origin=self.headers.get('Origin')
            if origin and origin!=f'http://127.0.0.1:{self.server.server_port}':raise Rejected(403,'Invalid local origin.')
    def host(self):
        h=self.headers.get('Host','')
        expected=f'{self.server.server_address[0]}:{self.server.server_port}'
        if h!=expected:raise Rejected(403,'Invalid host.')
    def do_GET(self):
        try:
            self.host()
            if self.server.mode!='admin':raise Rejected(404,'Not found.')
            static={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/logo.webp':'logo.webp'}
            if self.path in static:
                f=HERE/static[self.path];typ={'html':'text/html; charset=utf-8','js':'text/javascript; charset=utf-8','css':'text/css; charset=utf-8','webp':'image/webp'}[f.suffix[1:]]
                return self.send(200,f.read_bytes(),typ)
            self.auth()
            if self.path!='/api/dashboard':raise Rejected(404,'Not found.')
            return self.send(200,{'ok':True,**self.server.lab.dashboard(),'connection':self.server.info})
        except Rejected as e:self.send(e.status,{'ok':False,'message':str(e)})
        except Exception:self.send(500,{'ok':False,'message':'Local lab unavailable.'})
    def do_POST(self):
        try:
            self.host();self.auth()
            if self.headers.get_content_type()!='application/json':raise Rejected(415,'JSON required.')
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=4096:raise Rejected(413,'Invalid request size.')
            b=json.loads(self.rfile.read(n))
            if not isinstance(b,dict):raise Rejected(400,'Invalid request.')
            lab=self.server.lab
            if self.server.mode=='device':
                if self.path!='/api/test/punch':raise Rejected(404,'Not found.')
                return self.send(200,lab.punch(b,'ANDROID'))
            if self.path=='/api/add':lab.add(b)
            elif self.path=='/api/enroll':lab.enroll(b)
            elif self.path=='/api/revoke':lab.revoke(b)
            elif self.path=='/api/test/punch':return self.send(200,lab.punch(b,'PC'))
            else:raise Rejected(404,'Not found.')
            self.send(200,{'ok':True,'testOnly':True})
        except Rejected as e:self.send(e.status,{'ok':False,'message':str(e)})
        except (ValueError,TypeError):self.send(400,{'ok':False,'message':'Invalid request.'})
        except Exception:self.send(500,{'ok':False,'message':'Local lab unavailable.'})

def main():
    p=argparse.ArgumentParser();p.add_argument('--ip');p.add_argument('--data-dir');p.add_argument('--no-browser',action='store_true');p.add_argument('--self-test',action='store_true');a=p.parse_args()
    if a.self_test:
        with tempfile.TemporaryDirectory() as folder:
            lab=Lab(Path(folder)/'test-only.sqlite3')
            lab.enroll({'employee':'TEST-001','pin':'715294','card':''})
            result=lab.punch({'employee':'TEST-001','pin':'715294','method':'PIN','kind':'MAIN','request':str(uuid.uuid4())},'PC')
            assert result['testOnly'] and not result['payrollSaved']
            certificate('192.168.1.2',folder)
            assert all((HERE/f).is_file() for f in ('index.html','app.js','style.css','logo.webp'))
            print('V5.2 packaged runtime self-test passed.')
        return
    folder=Path(a.data_dir) if a.data_dir else Path(os.environ.get('LOCALAPPDATA',str(Path.home())))/'HasaniAttendanceLabV52'
    lab=Lab(folder/'test-only.sqlite3');ip=private_ip(a.ip) if a.ip else default_ip();device=None;info={}
    with tempfile.TemporaryDirectory(prefix='hasani-lab-') as certdir:
        if ip:
            try:
                ctx,fingerprint=certificate(ip,certdir);token=secrets.token_urlsafe(24)
                device=Server((ip,8766),lab,token,'device');device.tls_context=ctx
                info={'url':f'https://{ip}:8766','fingerprint':fingerprint,'token':token}
                threading.Thread(target=device.serve_forever,daemon=True).start()
            except OSError:info={'error':'LAN port unavailable. Use PC testing or restart with --ip.'}
        else:info={'error':'Private Wi-Fi address not detected. Use PC testing or restart with --ip.'}
        admin_token=secrets.token_urlsafe(32);admin=Server(('127.0.0.1',0),lab,admin_token,'admin',info)
        url=f'http://127.0.0.1:{admin.server_port}/#{admin_token}'
        print('HASANI V5.2 LOCAL LAB — synthetic testing only. Close this window to stop.',flush=True)
        if not a.no_browser:webbrowser.open(url)
        try:admin.serve_forever()
        except KeyboardInterrupt:pass
        finally:
            admin.server_close()
            if device:device.shutdown();device.server_close()
if __name__=='__main__':main()
