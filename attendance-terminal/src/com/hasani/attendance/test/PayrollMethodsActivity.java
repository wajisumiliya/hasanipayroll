package com.hasani.attendance.test;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.nfc.NfcAdapter;
import android.view.Gravity;
import android.view.WindowManager;
import android.text.InputType;
import android.widget.*;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;
import org.json.JSONArray;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Dedicated branch terminal, independent of the unchanged HED2073 pilot. */
public final class PayrollMethodsActivity extends Activity {
 private static final int BG=0xff09182a,GOLD=0xffedcb87,INK=0xffebf5ff,MUTED=0xffa5bcd2;
 private static final String ROOT="/api/attendance-payroll-v53/",ALIAS="hasani_payroll_v53_terminal";
 private static final ExecutorService worker=Executors.newSingleThreadExecutor();
 private final android.os.Handler renewHandler=new android.os.Handler(android.os.Looper.getMainLooper());
 private final Runnable renewalTick=()->{if(this.active&&!isDestroyed()){if(this.busy)scheduleRenew(true);else connect(false);}};
 private String[] shownMethods=new String[0];
 private LinearLayout root,setup,entry;private EditText token,employee,pin,qr;private TextView status,branch,cardLabel;private ImageView photo;private Spinner method,mode;private Button authorize,punch,scan,qrScan;private NfcAdapter nfc;
 private boolean busy,active,registered,authorized;private int scanEpoch;private String card="",deviceToken="",requestId="",pendingEmployee="",pendingMethod="",pendingMode="",pendingCard="",pendingQr="";
 private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
 private TextView txt(String s,int size,int color){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);if(size>=20)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
 private void add(LinearLayout to,android.view.View view,int gap){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(gap);to.addView(view,p);}
 private EditText field(LinearLayout to,String label,int limit,boolean secret,boolean numeric){add(to,txt(label,14,GOLD),8);EditText e=new EditText(this);e.setSingleLine(true);e.setSaveEnabled(false);e.setTextColor(INK);e.setInputType(numeric?(InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD):secret?(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD):(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS));e.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(limit)});add(to,e,2);return e;}
 private Button button(LinearLayout to,String label,Runnable action){Button b=new Button(this);b.setAllCaps(false);b.setText(label);b.setTextColor(GOLD);b.setTextSize(16);b.setMinimumHeight(dp(48));GradientDrawable g=new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xff30435b,0xff132337});g.setCornerRadius(dp(12));g.setStroke(dp(1),0xffbc9355);b.setBackground(g);b.setOnClickListener(v->action.run());add(to,b,8);return b;}
 private LinearLayout stack(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
 private void options(Spinner s,String[] labels){ArrayAdapter<String> a=new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,labels){@Override public android.view.View getView(int p,android.view.View v,android.view.ViewGroup g){TextView t=(TextView)super.getView(p,v,g);t.setTextColor(INK);return t;}};s.setAdapter(a);}
 @Override public void onCreate(Bundle state){super.onCreate(state);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  ScrollView sc=new ScrollView(this);sc.setFillViewport(true);sc.setBackgroundColor(BG);LinearLayout outer=new LinearLayout(this);outer.setGravity(Gravity.CENTER_HORIZONTAL);outer.setPadding(dp(18),dp(18),dp(18),dp(18));sc.addView(outer);root=stack();outer.addView(root,new LinearLayout.LayoutParams(Math.min(dp(720),getResources().getDisplayMetrics().widthPixels-dp(36)),-2));
  int art=getResources().getIdentifier("royal_gold_background","drawable",getPackageName());if(art!=0)sc.setBackgroundResource(art);
  add(root,txt("HASANI SMART ATTENDANCE • V6.1",24,GOLD),0);branch=txt("Branch terminal • Payroll",16,INK);add(root,branch,4);
  setup=stack();add(root,setup,10);add(setup,txt("Administrator: authorize this terminal in the HQ enrollment console and enter the temporary device token. No payroll administrator password is stored on this device.",14,MUTED),0);
  token=field(setup,"Terminal authorization token",43,true,false);authorize=button(setup,"Authorize payroll terminal",()->connect(true));
  entry=stack();add(root,entry,8);add(entry,txt("Choose method and MAIN / BREAK or automatic shift recognition.",14,MUTED),0);
  method=new Spinner(this);add(entry,method,8);options(method,new String[]{"PIN"});mode=new Spinner(this);add(entry,mode,8);options(mode,new String[]{"AUTO","MAIN","BREAK"});
  employee=field(entry,"Employee ID (PIN method)",128,false,false);
  qr=field(entry,"QR card payload (keyboard / USB QR reader)",49,false,false);qr.setVisibility(android.view.View.GONE);qrScan=button(entry,"Scan QR card with camera",()->{if(!busy)startActivityForResult(new android.content.Intent(this,QrScanActivity.class),92);});
  cardLabel=txt("No NFC card read.",14,MUTED);add(entry,cardLabel,5);scan=button(entry,"Read NFC card",()->scanCard());
  pin=field(entry,"Employee PIN",8,true,true);punch=button(entry,"RECORD ATTENDANCE",()->submit());
  method.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){public void onItemSelected(android.widget.AdapterView<?> a,android.view.View v,int pos,long id){clearCredential();refresh();}public void onNothingSelected(android.widget.AdapterView<?> a){}});
  add(root,txt("Face / external dual-thumb: hardware and matching SDK not yet verified. Existing HED2073 fingerprint remains on the main screen.",13,MUTED),12);
  photo=new ImageView(this);photo.setScaleType(ImageView.ScaleType.FIT_CENTER);photo.setContentDescription("Employee photo");photo.setVisibility(android.view.View.GONE);root.addView(photo,new LinearLayout.LayoutParams(-1,dp(116)));status=txt("Checking authorization…",17,INK);add(root,status,12);button(root,"Refresh terminal status",()->connect(false));button(root,"Return to Royal Gold clock",()->finish());
  try{nfc=NfcAdapter.getDefaultAdapter(this);}catch(Exception ignored){}
  setContentView(sc);refresh();
 }
 private String method(){Object selected=method.getSelectedItem();return selected==null?"PIN":selected.toString();}
 private void refresh(){if(setup==null)return;setup.setVisibility(authorized?android.view.View.GONE:android.view.View.VISIBLE);entry.setVisibility(registered?android.view.View.VISIBLE:android.view.View.GONE);authorize.setEnabled(!busy);punch.setEnabled(!busy&&registered);employee.setEnabled(!busy);pin.setEnabled(!busy);qr.setEnabled(!busy);method.setEnabled(!busy);mode.setEnabled(!busy);boolean n=method().equals("NFC_PIN");scan.setVisibility(n?android.view.View.VISIBLE:android.view.View.GONE);scan.setEnabled(!busy&&nfc!=null&&nfc.isEnabled());cardLabel.setVisibility(n?android.view.View.VISIBLE:android.view.View.GONE);qr.setVisibility(method().equals("QR_PIN")?android.view.View.VISIBLE:android.view.View.GONE);qrScan.setVisibility(method().equals("QR_PIN")?android.view.View.VISIBLE:android.view.View.GONE);qrScan.setEnabled(!busy);}
 private void stopScan(){scanEpoch++;if(nfc!=null)try{nfc.disableReaderMode(this);}catch(Exception ignored){}}
 private void clearCredential(){stopScan();pin.setText("");qr.setText("");card="";cardLabel.setText("No NFC card read.");}
 private void scanCard(){if(!active||busy||nfc==null||!nfc.isEnabled())return;stopScan();card="";cardLabel.setText("Tap your NFC card.");final int epoch=scanEpoch;
  try{nfc.enableReaderMode(this,tag->{byte[] bytes=tag.getId();runOnUiThread(()->{try{if(!active||epoch!=scanEpoch)return;stopScan();card=LocalLabApi.cardHex(bytes);cardLabel.setText("NFC card read. Enter PIN.");}catch(Exception e){cardLabel.setText("Unsupported NFC card.");}finally{CredentialTrial.wipe(bytes);}});},NfcAdapter.FLAG_READER_NFC_A|NfcAdapter.FLAG_READER_NFC_B|NfcAdapter.FLAG_READER_NFC_F|NfcAdapter.FLAG_READER_NFC_V|NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK,null);}catch(Exception x){cardLabel.setText("NFC unavailable.");}
 }
 private SecretKey key()throws Exception{KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);if(!ks.containsAlias(ALIAS)){KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());g.generateKey();}return (SecretKey)ks.getKey(ALIAS,null);}
 private void saveState(TerminalRenewal.State state)throws Exception{
  // A single authenticated-encryption envelope and synchronous preference commit make both slots atomic.
  String value=new JSONObject().put("current",state.current).put("pending",state.pending).put("device",state.device).toString();
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());byte[] plaintext=value.getBytes(StandardCharsets.UTF_8);byte[] ciphertext;
  try{ciphertext=c.doFinal(plaintext);}finally{java.util.Arrays.fill(plaintext,(byte)0);}
  if(!getSharedPreferences("payroll_v53",MODE_PRIVATE).edit().putString("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP)).putString("value",Base64.encodeToString(ciphertext,Base64.NO_WRAP)).commit())throw new IllegalStateException("Terminal storage failed.");
 }
 private TerminalRenewal.State loadState()throws Exception{
  android.content.SharedPreferences p=getSharedPreferences("payroll_v53",MODE_PRIVATE);String v=p.getString("value","");if(v.isEmpty())return TerminalRenewal.State.empty();
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(p.getString("iv",""),Base64.NO_WRAP)));byte[] plaintext=c.doFinal(Base64.decode(v,Base64.NO_WRAP));
  try{String value=new String(plaintext,StandardCharsets.UTF_8);if(TerminalRenewal.valid(value))return TerminalRenewal.State.current(value);JSONObject envelope=new JSONObject(value);return new TerminalRenewal.State(envelope.getString("current"),envelope.getString("pending"),envelope.getString("device"));}
  finally{java.util.Arrays.fill(plaintext,(byte)0);}
 }
 private TerminalRenewal renewal(){
  return new TerminalRenewal(new TerminalRenewal.Store(){
   public TerminalRenewal.State load()throws Exception{return loadState();}
   public void save(TerminalRenewal.State state)throws Exception{saveState(state);}
  },new TerminalRenewal.Server(){
   public TerminalRenewal.Status status(String candidate)throws Exception{
    JSONObject r;try{r=PayrollApi.https(ROOT+"device-status",candidate,new JSONObject());}
    catch(PayrollApi.Failure f){if(f.code==401)throw new TerminalRenewal.Unauthorized();throw f;}
    if(!r.optBoolean("ok"))throw new IllegalStateException("Terminal rejected.");
    JSONArray m=r.optJSONArray("methods");java.util.ArrayList<String> enabled=new java.util.ArrayList<>();
    if(m!=null)for(int i=0;i<m.length();i++){String s=m.optString(i);if(s.equals("PIN")||s.equals("NFC_PIN")||s.equals("QR_PIN"))enabled.add(s);}
    return new TerminalRenewal.Status(r.optString("deviceId"),r.optString("branchId"),r.optString("label"),r.optString("expires"),r.optBoolean("renewalEnabled"),r.optBoolean("renewalDue"),enabled.toArray(new String[0]));
   }
   public void rotate(String current,String next,String expectedDevice)throws Exception{
    JSONObject r=PayrollApi.https(ROOT+"device-renew",current,new JSONObject().put("nextToken",next));
    if(!r.optBoolean("ok")||!expectedDevice.equals(r.optString("deviceId")))throw new SecurityException("Renewal response not confirmed.");
   }
  },TerminalRenewal::newToken);
 }
 private void scheduleRenew(boolean retry){renewHandler.removeCallbacks(renewalTick);if(active&&!isDestroyed())renewHandler.postDelayed(renewalTick,retry?300000L:3600000L);}
 private void connect(boolean supplied){
  if(busy)return;String entered=supplied?token.getText().toString().trim():"";token.setText("");
  if(supplied&&!TerminalRenewal.valid(entered)){status.setText("Enter the 43-character authorization token.");return;}
  renewHandler.removeCallbacks(renewalTick);busy=true;refresh();
  worker.execute(()->{
   try{TerminalRenewal service=renewal();TerminalRenewal.Result result=supplied?service.authorize(entered):service.refresh();
    runOnUiThread(()->{if(isDestroyed())return;busy=false;
     if(result==null){authorized=false;registered=false;deviceToken="";status.setText("Terminal not authorized. Contact HQ.");}
     else{TerminalRenewal.Status s=result.status;authorized=true;registered=s.methods.length>0;deviceToken=result.token;branch.setText(s.label+" • "+s.branch);
      if(!java.util.Arrays.equals(shownMethods,s.methods)){shownMethods=s.methods.clone();if(registered)options(method,shownMethods);}
      status.setText((registered?"Payroll terminal ready.":"Authorized; payroll methods disabled by HQ.")+"\n"+(s.enabled?(result.retry?"Automatic renewal pending; will retry.":"Automatic renewal enabled."):"Automatic renewal disabled by HQ.")+(s.expires.isEmpty()?"":"\nAuthorization expiry: "+s.expires));
     }
     refresh();if(result!=null)scheduleRenew(result.retry||supplyDue(supplied,result));
    });
   }catch(Exception ex){runOnUiThread(()->{if(isDestroyed())return;busy=false;registered=false;deviceToken="";
     // A network/server error or rejected new entry must not erase either encrypted token slot.
     authorized=false;status.setText(ex instanceof TerminalRenewal.Unauthorized?"Terminal authorization expired or revoked. Contact HQ.":"Terminal not connected. Stored authorization retained; retrying.");
     refresh();scheduleRenew(true);
    });}
  });
 }
 private boolean supplyDue(boolean supplied,TerminalRenewal.Result result){return supplied&&result.status.enabled&&result.status.due;}
 private void submit(){if(!active||busy||!registered)return;photo.setImageDrawable(null);photo.setVisibility(android.view.View.GONE);final String m=method(),op=mode.getSelectedItem().toString(),e=employee.getText().toString().trim(),p=pin.getText().toString(),q=qr.getText().toString().trim(),c=card,t=deviceToken;
  if(!p.matches("\\d{6,8}")||m.equals("PIN")&&e.isEmpty()||m.equals("NFC_PIN")&&c.isEmpty()||m.equals("QR_PIN")&&!q.matches("HSA53:[A-Za-z0-9_-]{43}")){status.setText("Complete the selected credential and PIN.");return;}
  // Keep the same request ID after an uncertain transport error. Clear on confirmed server response.
  if(requestId.isEmpty()||!pendingEmployee.equals(e)||!pendingMethod.equals(m)||!pendingMode.equals(op)||!pendingCard.equals(c)||!pendingQr.equals(q)){requestId=UUID.randomUUID().toString();pendingEmployee=e;pendingMethod=m;pendingMode=op;pendingCard=c;pendingQr=q;}
  final String request=requestId;clearCredential();busy=true;refresh();status.setText("Verifying and saving to payroll…");
  worker.execute(()->{String message;android.graphics.Bitmap picture=null;boolean definite=false,revoked=false;
   try{JSONObject body=new JSONObject().put("method",m).put("mode",op).put("pin",p).put("requestId",request);if(m.equals("PIN"))body.put("employeeId",e);if(m.equals("NFC_PIN"))body.put("card",c);if(m.equals("QR_PIN"))body.put("qr",q);
    JSONObject result=PayrollApi.https(ROOT+"punch",t,body);if(!result.optBoolean("ok")||!result.optBoolean("payrollSaved"))throw new IllegalStateException("Save not confirmed.");
    definite=true;try{String encoded=result.optString("photo");if(!encoded.isEmpty()&&encoded.length()<=700000){byte[] bytes=Base64.decode(encoded,Base64.DEFAULT);android.graphics.BitmapFactory.Options opt=new android.graphics.BitmapFactory.Options();opt.inJustDecodeBounds=true;android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length,opt);if(opt.outWidth>0&&opt.outHeight>0){int sample=1;while(opt.outWidth/sample>1024||opt.outHeight/sample>1024)sample*=2;opt.inSampleSize=sample;opt.inJustDecodeBounds=false;picture=android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length,opt);}}}catch(Exception ignored){}message=result.optString("name")+" • "+result.optString("employeeId")+"\n"+result.optString("action")+"  "+result.optString("time")+" MYT\nPAYROLL SAVED";
   }catch(PayrollApi.Failure ex){definite=ex.code>=400&&ex.code<500;revoked=ex.code==401;message=definite?ex.getMessage():"Save not confirmed. Check HQ record before retrying.";}
   catch(Exception ex){message="Save not confirmed. Check HQ record before retrying.";}
   final String msg=message;final android.graphics.Bitmap image=picture;final boolean clear=definite,invalid=revoked;
   runOnUiThread(()->{if(isDestroyed())return;if(clear){requestId="";pendingEmployee="";pendingMethod="";pendingMode="";pendingCard="";pendingQr="";}if(invalid){registered=false;authorized=false;deviceToken="";scheduleRenew(true);}busy=false;if(active){status.setText(msg);if(image!=null){photo.setImageBitmap(image);photo.setVisibility(android.view.View.VISIBLE);}final String current=msg;status.postDelayed(()->{if(active&&!busy&&status.getText().toString().equals(current)&&current.contains("PAYROLL SAVED")){photo.setImageDrawable(null);photo.setVisibility(android.view.View.GONE);status.setText("Ready for next employee.");}},5000);}refresh();});
  });
 }
 @Override protected void onActivityResult(int request,int result,android.content.Intent data){super.onActivityResult(request,result,data);if(request==92&&result==RESULT_OK&&data!=null){String value=data.getStringExtra("qr");if(value!=null&&value.matches("HSA53:[A-Za-z0-9_-]{43}")){qr.setText(value);status.setText("QR card read. Enter PIN.");}}}
 @Override protected void onResume(){super.onResume();active=true;if(!busy)connect(false);else scheduleRenew(true);}
 @Override protected void onPause(){active=false;renewHandler.removeCallbacks(renewalTick);clearCredential();photo.setImageDrawable(null);photo.setVisibility(android.view.View.GONE);if(status.getText().toString().contains("PAYROLL SAVED"))status.setText("Ready for next employee.");super.onPause();}
 @Override protected void onDestroy(){active=false;renewHandler.removeCallbacks(renewalTick);stopScan();deviceToken="";requestId="";pendingCard="";pendingQr="";super.onDestroy();}
}
