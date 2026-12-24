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
import org.json.JSONObject;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Synthetic PC lab only, never calls PayrollApi or changes pilot state. */
public final class LocalLabActivity extends Activity {
 private static final int BG=0xff09182a,GOLD=0xffedcb87,INK=0xffebf5ff,MUTED=0xffa5bcd2;
 private LinearLayout root;private EditText url,fingerprint,token,employee,pin;private TextView status,cardText;private CheckBox useCard;private Button main,breaks,read;private NfcAdapter nfc;private String card="";private boolean active,busy;private int epoch;private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
 private TextView txt(String s,int size,int color,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
 private void add(android.view.View v,int gap){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(gap);root.addView(v,p);}
 private EditText field(String label,boolean secret,int max){add(txt(label,14,GOLD,true),10);EditText f=new EditText(this);f.setSingleLine(true);f.setSaveEnabled(false);f.setTextColor(INK);f.setHintTextColor(MUTED);f.setInputType(secret?InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD:InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);f.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(max)});add(f,2);return f;}
 private Button button(String label,Runnable action){Button b=new Button(this);b.setAllCaps(false);b.setText(label);b.setTextColor(GOLD);b.setTextSize(16);b.setMinHeight(dp(52));GradientDrawable g=new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xff30435b,0xff132337});g.setCornerRadius(dp(12));g.setStroke(dp(1),0xffbc9355);b.setBackground(g);b.setOnClickListener(v->action.run());add(b,10);return b;}
 @Override public void onCreate(Bundle state){super.onCreate(state);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  ScrollView sc=new ScrollView(this);sc.setFillViewport(true);sc.setBackgroundColor(BG);LinearLayout outer=new LinearLayout(this);outer.setGravity(Gravity.CENTER_HORIZONTAL);outer.setPadding(dp(20),dp(30),dp(20),dp(30));sc.addView(outer);
  root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);outer.addView(root,new LinearLayout.LayoutParams(Math.min(dp(700),getResources().getDisplayMetrics().widthPixels-dp(40)),-2));
  int art=getResources().getIdentifier("royal_gold_background","drawable",getPackageName());if(art!=0)sc.setBackgroundResource(art);
  add(txt("HASANI • LOCAL PC TEST V5.2",24,GOLD,true),5);add(txt("Synthetic employees only. No production payroll writes. Copy the temporary connection values from the PC console.",15,MUTED,false),8);
  url=field("Private PC HTTPS URL",false,64);url.setHint("https://192.168.x.x:8766");
  fingerprint=field("PC certificate SHA-256",false,64);token=field("Temporary device token",true,32);employee=field("TEST employee ID",false,30);employee.setText("TEST-001");pin=field("Test PIN (6–8 digits)",true,8);pin.setInputType(InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD);
  useCard=new CheckBox(this);useCard.setTextColor(INK);useCard.setText("Require NFC test card + PIN");add(useCard,8);
  cardText=txt("No test card read.",14,MUTED,false);add(cardText,5);read=button("Scan test NFC card / show UID for PC enrollment",()->scan());
  main=button("MAIN IN / OUT • TEST",()->send("MAIN"));breaks=button("BREAK START / END • TEST",()->send("BREAK"));
  status=txt("Ready. Open the PC lab first.",16,INK,true);add(status,12);button("Clear connection and return",()->finish());
  try{nfc=NfcAdapter.getDefaultAdapter(this);}catch(RuntimeException e){nfc=null;}setContentView(sc);update();
 }
 private void update(){main.setEnabled(!busy);breaks.setEnabled(!busy);read.setEnabled(!busy&&nfc!=null&&nfc.isEnabled());}
 private void stopScan(){epoch++;if(nfc!=null)try{nfc.disableReaderMode(this);}catch(RuntimeException ignored){}}
 private void scan(){if(!active||busy||nfc==null||!nfc.isEnabled())return;stopScan();card="";cardText.setText("Tap a test card now.");int request=epoch;
  try{nfc.enableReaderMode(this,tag->{byte[] bytes=tag.getId();runOnUiThread(()->{try{if(!active||request!=epoch)return;stopScan();card=LocalLabApi.cardHex(bytes);cardText.setText("Test card UID: "+card+" — enter this in PC enrollment.");useCard.setChecked(true);}catch(Exception e){cardText.setText("Unsupported test card.");}finally{CredentialTrial.wipe(bytes);}});},NfcAdapter.FLAG_READER_NFC_A|NfcAdapter.FLAG_READER_NFC_B|NfcAdapter.FLAG_READER_NFC_F|NfcAdapter.FLAG_READER_NFC_V|NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK,null);}catch(RuntimeException e){stopScan();cardText.setText("NFC reader unavailable.");}
 }
 private void send(String kind){if(!active||busy)return;stopScan();
  String u=url.getText().toString().trim(),f=fingerprint.getText().toString().trim(),t=token.getText().toString().trim(),e=employee.getText().toString().trim().toUpperCase(java.util.Locale.ROOT),p=pin.getText().toString(),c=card;boolean n=useCard.isChecked();pin.setText("");card="";cardText.setText("No test card read.");
  if(n&&c.isEmpty()){status.setText("Read a test NFC card first.");return;}
  busy=true;update();int request=epoch;status.setText("Verifying with the local PC…");
  worker.execute(()->{String message;try{JSONObject result=LocalLabApi.punch(u,f,t,e,p,n?"NFC_PIN":"PIN",c,kind);message=result.optString("name")+"\n"+result.optString("action")+" • "+result.optString("time")+"\nTEST saved on PC. No payroll write.";}catch(IllegalArgumentException|IllegalStateException x){message=x.getMessage();}catch(Exception x){message="Local connection failed. Verify PC URL, fingerprint, Wi-Fi and firewall. Check PC records before retrying.";}
  final String reply=message;runOnUiThread(()->{busy=false;if(active&&request==epoch)status.setText(reply);update();});});
 }
 @Override protected void onResume(){super.onResume();active=true;update();}
 @Override protected void onPause(){active=false;stopScan();pin.setText("");card="";cardText.setText("No test card read.");super.onPause();}
 @Override protected void onDestroy(){active=false;stopScan();token.setText("");fingerprint.setText("");worker.shutdown();super.onDestroy();}
}
