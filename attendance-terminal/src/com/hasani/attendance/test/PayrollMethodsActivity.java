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
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private LinearLayout root,setup,entry;private EditText token,employee,pin,qr;private TextView status,branch,cardLabel;private ImageView photo;private Spinner method,mode;private Button authorize,punch,scan,qrScan;private NfcAdapter nfc;
 private boolean busy,active,registered;private int scanEpoch;private String card="",deviceToken="",requestId="",pendingEmployee="",pendingMethod="",pendingMode="",pendingCard="",pendingQr="";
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
  add(root,txt("HASANI SMART ATTENDANCE • V5.3",24,GOLD),0);branch=txt("Branch terminal • Payroll",16,INK);add(root,branch,4);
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
 private void refresh(){if(setup==null)return;setup.setVisibility(registered?android.view.View.GONE:android.view.View.VISIBLE);entry.setVisibility(registered?android.view.View.VISIBLE:android.view.View.GONE);authorize.setEnabled(!busy);punch.setEnabled(!busy&&registered);employee.setEnabled(!busy);pin.setEnabled(!busy);qr.setEnabled(!busy);method.setEnabled(!busy);mode.setEnabled(!busy);boolean n=method().equals("NFC_PIN");scan.setVisibility(n?android.view.View.VISIBLE:android.view.View.GONE);scan.setEnabled(!busy&&nfc!=null&&nfc.isEnabled());cardLabel.setVisibility(n?android.view.View.VISIBLE:android.view.View.GONE);qr.setVisibility(method().equals("QR_PIN")?android.view.View.VISIBLE:android.view.View.GONE);qrScan.setVisibility(method().equals("QR_PIN")?android.view.View.VISIBLE:android.view.View.GONE);qrScan.setEnabled(!busy);}
 private void stopScan(){scanEpoch++;if(nfc!=null)try{nfc.disableReaderMode(this);}catch(Exception ignored){}}
 private void clearCredential(){stopScan();pin.setText("");qr.setText("");card="";cardLabel.setText("No NFC card read.");}
 private void scanCard(){if(!active||busy||nfc==null||!nfc.isEnabled())return;stopScan();card="";cardLabel.setText("Tap your NFC card.");final int epoch=scanEpoch;
  try{nfc.enableReaderMode(this,tag->{byte[] bytes=tag.getId();runOnUiThread(()->{try{if(!active||epoch!=scanEpoch)return;stopScan();card=LocalLabApi.cardHex(bytes);cardLabel.setText("NFC card read. Enter PIN.");}catch(Exception e){cardLabel.setText("Unsupported NFC card.");}finally{CredentialTrial.wipe(bytes);}});},NfcAdapter.FLAG_READER_NFC_A|NfcAdapter.FLAG_READER_NFC_B|NfcAdapter.FLAG_READER_NFC_F|NfcAdapter.FLAG_READER_NFC_V|NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK,null);}catch(Exception x){cardLabel.setText("NFC unavailable.");}
 }
 private SecretKey key()throws Exception{KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);if(!ks.containsAlias(ALIAS)){KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());g.generateKey();}return (SecretKey)ks.getKey(ALIAS,null);}
 private void store(String value)throws Exception{Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());byte[] ciphertext=c.doFinal(value.getBytes(StandardCharsets.UTF_8));if(!getSharedPreferences("payroll_v53",MODE_PRIVATE).edit().putString("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP)).putString("value",Base64.encodeToString(ciphertext,Base64.NO_WRAP)).commit())throw new IllegalStateException("Terminal storage failed.");}
 private String load()throws Exception{android.content.SharedPreferences p=getSharedPreferences("payroll_v53",MODE_PRIVATE);String v=p.getString("value","");if(v.isEmpty())return "";Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(p.getString("iv",""),Base64.NO_WRAP)));return new String(c.doFinal(Base64.decode(v,Base64.NO_WRAP)),StandardCharsets.UTF_8);}
 private void clearStored(){getSharedPreferences("payroll_v53",MODE_PRIVATE).edit().clear().apply();}
 private void connect(boolean supplied){if(busy)return;String entered=supplied?token.getText().toString().trim():"";token.setText("");if(supplied&&!entered.matches("[A-Za-z0-9_-]{43}")){status.setText("Enter the 43-character authorization token.");return;}busy=true;refresh();
  worker.execute(()->{try{String candidate=supplied?entered:load();if(candidate.isEmpty()){runOnUiThread(()->{registered=false;deviceToken="";busy=false;status.setText("Terminal not authorized. Contact HQ.");refresh();});return;}
   JSONObject r=PayrollApi.https(ROOT+"device-status",candidate,new JSONObject());if(!r.optBoolean("ok"))throw new IllegalStateException("Terminal rejected.");JSONArray m=r.optJSONArray("methods");java.util.ArrayList<String> enabled=new java.util.ArrayList<>();if(m!=null)for(int i=0;i<m.length();i++){String s=m.optString(i);if(s.equals("PIN")||s.equals("NFC_PIN")||s.equals("QR_PIN"))enabled.add(s);}if(enabled.isEmpty())throw new IllegalStateException("No attendance methods enabled by headquarters.");if(supplied)store(candidate);
   runOnUiThread(()->{if(isDestroyed())return;registered=true;deviceToken=candidate;branch.setText(r.optString("label")+" • "+r.optString("branchId"));options(method,enabled.toArray(new String[0]));status.setText("Payroll terminal ready.");busy=false;refresh();});
  }catch(Exception ex){if(ex instanceof PayrollApi.Failure&&((PayrollApi.Failure)ex).code==401)clearStored();runOnUiThread(()->{if(isDestroyed())return;registered=false;deviceToken="";busy=false;status.setText("Terminal not connected. Confirm server activation and authorization with HQ.");refresh();});}});
 }
 private void submit(){if(!active||busy||!registered)return;photo.setImageDrawable(null);photo.setVisibility(android.view.View.GONE);final String m=method(),op=mode.getSelectedItem().toString(),e=employee.getText().toString().trim(),p=pin.getText().toString(),q=qr.getText().toString().trim(),c=card,t=deviceToken;
  if(!p.matches("\\d{6,8}")||m.equals("PIN")&&e.isEmpty()||m.equals("NFC_PIN")&&c.isEmpty()||m.equals("QR_PIN")&&!q.matches("HSA53:[A-Za-z0-9_-]{43}")){status.setText("Complete the selected credential and PIN.");return;}
  // Keep the same request ID after an uncertain transport error. Clear on confirmed server response.
  if(requestId.isEmpty()||!pendingEmployee.equals(e)||!pendingMethod.equals(m)||!pendingMode.equals(op)||!pendingCard.equals(c)||!pendingQr.equals(q)){requestId=UUID.randomUUID().toString();pendingEmployee=e;pendingMethod=m;pendingMode=op;pendingCard=c;pendingQr=q;}
  final String request=requestId;clearCredential();busy=true;refresh();status.setText("Verifying and saving to payroll…");
  worker.execute(()->{String message;android.graphics.Bitmap picture=null;boolean definite=false,revoked=false;
   try{JSONObject body=new JSONObject().put("method",m).put("mode",op).put("pin",p).put("requestId",request);if(m.equals("PIN"))body.put("employeeId",e);if(m.equals("NFC_PIN"))body.put("card",c);if(m.equals("QR_PIN"))body.put("qr",q);
    JSONObject result=PayrollApi.https(ROOT+"punch",t,body);if(!result.optBoolean("ok")||!result.optBoolean("payrollSaved"))throw new IllegalStateException("Save not confirmed.");
    definite=true;try{String encoded=result.optString("photo");if(!encoded.isEmpty()&&encoded.length()<=700000){byte[] bytes=Base64.decode(encoded,Base64.DEFAULT);android.graphics.BitmapFactory.Options opt=new android.graphics.BitmapFactory.Options();opt.inJustDecodeBounds=true;android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length,opt);if(opt.outWidth>0&&opt.outHeight>0){int sample=1;while(opt.outWidth/sample>1024||opt.outHeight/sample>1024)sample*=2;opt.inSampleSize=sample;opt.inJustDecodeBounds=false;picture=android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length,opt);}}}catch(Exception ignored){}message=result.optString("name")+" • "+result.optString("employeeId")+"\n"+result.optString("action")+"  "+result.optString("time")+" MYT\nPAYROLL SAVED";
   }catch(PayrollApi.Failure ex){definite=ex.code>=400&&ex.code<500;revoked=ex.code==401;if(revoked)clearStored();message=definite?ex.getMessage():"Save not confirmed. Check HQ record before retrying.";}
   catch(Exception ex){message="Save not confirmed. Check HQ record before retrying.";}
   final String msg=message;final android.graphics.Bitmap image=picture;final boolean clear=definite,invalid=revoked;
   runOnUiThread(()->{if(isDestroyed())return;if(clear){requestId="";pendingEmployee="";pendingMethod="";pendingMode="";pendingCard="";pendingQr="";}if(invalid){registered=false;deviceToken="";}busy=false;if(active){status.setText(msg);if(image!=null){photo.setImageBitmap(image);photo.setVisibility(android.view.View.VISIBLE);}final String current=msg;status.postDelayed(()->{if(active&&!busy&&status.getText().toString().equals(current)&&current.contains("PAYROLL SAVED")){photo.setImageDrawable(null);photo.setVisibility(android.view.View.GONE);status.setText("Ready for next employee.");}},5000);}refresh();});
  });
 }
 @Override protected void onActivityResult(int request,int result,android.content.Intent data){super.onActivityResult(request,result,data);if(request==92&&result==RESULT_OK&&data!=null){String value=data.getStringExtra("qr");if(value!=null&&value.matches("HSA53:[A-Za-z0-9_-]{43}")){qr.setText(value);status.setText("QR card read. Enter PIN.");}}}
 @Override protected void onResume(){super.onResume();active=true;if(!busy&&!registered)connect(false);}
 @Override protected void onPause(){active=false;clearCredential();photo.setImageDrawable(null);photo.setVisibility(android.view.View.GONE);if(status.getText().toString().contains("PAYROLL SAVED"))status.setText("Ready for next employee.");super.onPause();}
 @Override protected void onDestroy(){active=false;stopScan();deviceToken="";requestId="";pendingCard="";pendingQr="";worker.shutdown();super.onDestroy();}
}
