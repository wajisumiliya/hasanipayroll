// Existing Payroll authentication and Super Admin authorization remain authoritative.
export function installIamSync(app,{pool,authenticate,fetcher=fetch,key=process.env.IAM_SYNC_KEY}){
 app.post('/api/administration/iam-sync',authenticate,async(req,res)=>{
  if(req.user?.is_super_admin!==true||String(req.user?.role).toLowerCase()!=='admin'||req.user?.admin_scope!=null||req.auth?.app_metadata?.staff_scope!=null||req.auth?.app_metadata?.is_reviewer===true)return res.status(403).json({ok:false,message:'Super Admin access required.'});
  if(typeof key!=='string'||key.length<32)return res.status(503).json({ok:false,message:'IAM connector disabled.'});
  const ticket=req.body?.ticket;
  if(!req.body||Object.keys(req.body).join(',')!=='ticket'||typeof ticket!=='string'||! /^[a-f0-9]{64}$/.test(ticket))return res.status(400).json({ok:false,message:'Invalid IAM sync code.'});
  try{
   const result=await pool.query('SELECT username,display_name,role,branch_id,is_active,is_super_admin FROM public.app_user ORDER BY username');
   if(!result.rows.length||result.rows.length>5000||result.rows.some(r=>typeof r.is_active!=='boolean'))throw Error();
   const accounts=result.rows.map(r=>({username:r.username,name:r.display_name||'',role:r.is_super_admin?'super_admin':r.role,branch:r.branch_id==null?'':String(r.branch_id),active:r.is_active}));
   const upstream=await fetcher('https://hasani-workspace-api.onrender.com/iam/ingest/payroll',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({ticket,accounts})});
   if(!upstream.ok)return res.status(upstream.status===409?409:502).json({ok:false,message:'IAM sync code expired or relay unavailable.'});
   return res.json({ok:true});
  }catch{return res.status(502).json({ok:false,message:'IAM roster sync unavailable.'})}
 });
}
