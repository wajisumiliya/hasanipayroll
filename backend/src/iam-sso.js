import { createHash, createHmac, randomBytes } from 'node:crypto';
const origin='https://hasanihub.onrender.com';
const endpoint='https://hasani-workspace-api.onrender.com/iam/api/sso/payroll/';
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const accountId=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._@+-]{0,119}$/.test(v);
const reserved=new Set(['hbreq','account','account@attendance.local','adminloc','adminfrn']);
function config(env){
 const key=env.IAM_SSO_KEY,account=env.IAM_SSO_ADMIN_ID;
 if(env.IAM_SSO_ENABLED!=='true'||!hex(key)||!accountId(account)||reserved.has(account.toLowerCase())||
   Object.entries(env).some(([name,value])=>name!=='IAM_SSO_KEY'&&(/KEY|SECRET|PASSWORD/.test(name))&&value===key))return null;
 return {key,account};
}
function eligible(user,c){
 return !!user&&user.username===c.account&&user.isActive===true&&
   user.is_active===true&&String(user.role).toLowerCase()==='admin'&&
   user.is_super_admin===true&&user.admin_scope==null&&
   user.mustChangePassword!==true&&user.must_change_password!==true&&user.first_login!==true&&
   typeof user.passwordHash==='string'&&/^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/.test(user.passwordHash);
}
function fingerprint(user,key){
 return createHmac('sha256',key).update(JSON.stringify([user.username,user.passwordHash,user.admin_session_version??0])).digest('hex');
}
async function relay(c,action,body,fetcher){
 try{
  const response=await fetcher(endpoint+action,{method:'POST',redirect:'error',signal:AbortSignal.timeout(7000),
   headers:{Authorization:'Bearer '+c.key,'Content-Type':'application/json'},body:JSON.stringify(body)});
  return response.ok?await response.json():null;
 }catch{return null}
}
export function createIamSso({env=process.env,findUser,issueToken,publicUser,fetcher=fetch,now=Date.now,isReviewer=()=>false}){
 const validUser=(user,c)=>eligible(user,c)&&!isReviewer(user);
 return {
  async exchange(req,res){
   res.set('Cache-Control','no-store');
   const reject=()=>res.status(403).json({ok:false,message:'Single sign-on unavailable. Start again from Hasani One.'});
   try{
    const c=config(env),body=req.body;
    if(!c||req.get('origin')!==origin||!body||Object.keys(body).sort().join(',')!=='code,verifier'||!hex(body.code)||!hex(body.verifier))return reject();
    const user=await findUser(c.account);if(!validUser(user,c))return reject();
    const sessionHash=createHash('sha256').update(randomBytes(32)).digest('hex');
    const grant=await relay(c,'exchange',{code:body.code,verifier:body.verifier,sessionHash},fetcher);
    const time=now();
    if(grant?.accountId!==c.account||!Number.isSafeInteger(grant.expiresAt)||grant.expiresAt<=time+1000||grant.expiresAt>time+3600000)return reject();
    const fresh=await findUser(c.account);
    if(!validUser(fresh,c)||fingerprint(fresh,c.key)!==fingerprint(user,c.key))return reject();
    const expiresIn=Math.floor((grant.expiresAt-time)/1000);
    const safeUser=await publicUser(fresh);
    const accessToken=issueToken(fresh,{sessionHash,credential:fingerprint(fresh,c.key),expiresIn});
    return res.json({ok:true,accessToken,expiresIn,user:safeUser});
   }catch{return reject()}
  },
  async check(payload,user){
   const c=config(env),sso=payload.iamSso;
   if(!c||!validUser(user,c)||!sso||!hex(sso.sessionHash)||sso.credential!==fingerprint(user,c.key))return false;
   const result=await relay(c,'check',{sessionHash:sso.sessionHash},fetcher);
   return result?.accountId===c.account;
  }
 };
}
