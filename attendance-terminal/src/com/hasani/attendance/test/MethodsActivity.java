package com.hasani.attendance.test;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.os.SystemClock;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.*;
import android.text.InputType;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Hardware and local credential acceptance; isolated from the live pilot. */
public final class MethodsActivity extends Activity {
 private static final int BG=0xff09182a,GOLD=0xffedcb87,INK=0xffebf5ff,MUTED=0xffa5bcd2;
 private final CredentialTrial trial=new CredentialTrial();
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private NfcAdapter nfc;
 private TextView status,summary;
 private Button setup,verify,pair,check,face;
 private int scanMode=0,epoch=0;
 private boolean busy=false,active=false;
 private LinearLayout root;
 private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
 private TextView text(String s,int size,int color,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
 private void add(android.view.View v,int gap){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(gap);root.addView(v,p);}
 private Button button(String label,Runnable event){Button b=new Button(this);b.setAllCaps(false);b.setText(label);b.setTextColor(GOLD);b.setTextSize(16);b.setMinimumHeight(dp(52));GradientDrawable g=new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xff30435b,0xff132337});g.setCornerRadius(dp(12));g.setStroke(dp(1),0xffbc9355);b.setBackground(g);b.setOnClickListener(v->event.run());add(b,10);return b;}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BG);
  LinearLayout outer=new LinearLayout(this);outer.setGravity(Gravity.CENTER_HORIZONTAL);outer.setPadding(dp(20),dp(30),dp(20),dp(30));scroll.addView(outer);
  root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);outer.addView(root,new LinearLayout.LayoutParams(Math.min(dp(620),getResources().getDisplayMetrics().widthPixels-dp(40)),-2));
  int art=getResources().getIdentifier("royal_gold_background","drawable",getPackageName());if(art!=0)scroll.setBackgroundResource(art);
  ImageView logo=new ImageView(this);logo.setImageResource(getResources().getIdentifier("hasani_books_logo","drawable",getPackageName()));logo.setScaleType(ImageView.ScaleType.FIT_CENTER);logo.setBackgroundColor(Color.WHITE);logo.setContentDescription("Hasani Books");root.addView(logo,new LinearLayout.LayoutParams(-1,dp(56)));
  add(text("V5.2  |  MULTI-METHOD ACCEPTANCE",22,GOLD,true),20);
  add(text("Test credentials only. Do not use real employee PINs. No payroll punch or admin unlock is possible here. Test values are erased when this screen closes.",14,MUTED,false),8);
  summary=text("",15,INK,true);add(summary,12);
  button("Connect to local PC testing lab",()->{if(!busy)startActivity(new android.content.Intent(this,LocalLabActivity.class));});
  setup=button("1  •  Set / reset temporary test PIN",()->pinDialog(true,false));
  verify=button("2  •  Test PIN lock / unlock",()->pinDialog(false,false));
  pair=button("3  •  Pair an NFC test card",()->startNfc(1));
  check=button("4  •  Read NFC card + verify PIN",()->startNfc(2));
  face=button("5  •  Check front camera readiness",()->cameraCheck());
  status=text("Ready for device testing.",15,INK,false);add(status,16);
  button("Clear test credentials",()->{if(!busy){stopNfc();trial.clear();status.setText("Temporary credentials erased.");update();}});
  button("Return to Royal Gold attendance",()->finish());
  try{nfc=NfcAdapter.getDefaultAdapter(this);}catch(RuntimeException e){nfc=null;}
  setContentView(scroll);update();
 }
 private void update(){
  if(summary==null)return;summary.setText("PIN: "+(trial.configured()?"configured for test":"not configured")+"\nNFC: "+(nfc==null?"not supported":nfc.isEnabled()?(trial.cardPaired()?"test card paired":"available"):"disabled")+"\nFace: matching engine pending");
  setup.setEnabled(!busy);verify.setEnabled(!busy&&trial.configured());pair.setEnabled(!busy&&trial.configured()&&nfc!=null&&nfc.isEnabled());check.setEnabled(!busy&&trial.cardPaired()&&nfc!=null&&nfc.isEnabled());face.setEnabled(!busy);
 }
 private void pinDialog(boolean enrolling,boolean nfcPassed){
  if(!active||busy)return;stopNfc();
  EditText field=new EditText(this);field.setInputType(InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD);field.setSaveEnabled(false);field.setHint("6–8 digit test PIN");field.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(8)});
  new AlertDialog.Builder(this).setTitle(enrolling?"Create temporary test PIN":"Verify temporary PIN").setView(field)
   .setNegativeButton("Cancel",(d,w)->field.setText(""))
   .setPositiveButton(enrolling?"Set PIN":"Verify",(d,w)->{
    char[] pin=new char[field.length()];field.getText().getChars(0,field.length(),pin,0);field.setText("");
    if(!CredentialTrial.validPin(pin)){if(enrolling){Arrays.fill(pin,'\0');status.setText("Use a non-obvious 6–8 digit PIN.");return;}}
    busy=true;update();int request=epoch;
    worker.execute(()->{String message;
      try{if(enrolling){trial.setup(pin);message="Test PIN configured. Screen is ready to verify.";}
      else if(trial.locked(SystemClock.elapsedRealtime()))message="Test PIN locked for 5 minutes after repeated attempts.";
      else if(trial.verify(pin,SystemClock.elapsedRealtime()))message=nfcPassed?"NFC + PIN test verified. No payroll record saved.":"PIN test unlocked. No payroll record saved.";
      else message=trial.locked(SystemClock.elapsedRealtime())?"Test PIN locked for 5 minutes.":"Test PIN not accepted.";
      }catch(Exception e){message="Credential test failed safely.";}finally{Arrays.fill(pin,'\0');}
      final String result=message;runOnUiThread(()->{busy=false;if(!active||request!=epoch){trial.clear();update();return;}status.setText(result);update();});
    });
   }).setOnDismissListener(d->field.setText("")).show();
 }
 private void startNfc(int mode){
  if(!active||busy||nfc==null||!nfc.isEnabled()||!trial.configured())return;
  stopNfc();scanMode=mode;int request=++epoch;status.setText(mode==1?"Hold a test NFC card near the device.":"Tap the paired test NFC card.");
  try{nfc.enableReaderMode(this,tag->{
   byte[] card=tag.getId();
   runOnUiThread(()->{try{
    if(!active||epoch!=request||scanMode!=mode)return;stopNfc();
    if(mode==1){trial.pair(card);status.setText("NFC test card paired in memory. No card number retained.");}
    else if(trial.cardMatches(card)){status.setText("Test card recognized. Confirm PIN.");pinDialog(false,true);}
    else status.setText("NFC card not accepted.");
   }catch(Exception e){status.setText("Unsupported or unreadable NFC card.");}finally{CredentialTrial.wipe(card);update();}});
  },NfcAdapter.FLAG_READER_NFC_A|NfcAdapter.FLAG_READER_NFC_B|NfcAdapter.FLAG_READER_NFC_F|NfcAdapter.FLAG_READER_NFC_V|NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK,null);}
  catch(RuntimeException e){stopNfc();status.setText("NFC reader unavailable.");}
 }
 private void stopNfc(){scanMode=0;epoch++;if(nfc!=null)try{nfc.disableReaderMode(this);}catch(RuntimeException ignored){}}
 private void cameraCheck(){
  stopNfc();try{
   android.hardware.camera2.CameraManager manager=(android.hardware.camera2.CameraManager)getSystemService(CAMERA_SERVICE);
   boolean found=false;if(manager!=null)for(String id:manager.getCameraIdList()){
    Integer facing=manager.getCameraCharacteristics(id).get(android.hardware.camera2.CameraCharacteristics.LENS_FACING);
    if(facing!=null&&facing==android.hardware.camera2.CameraCharacteristics.LENS_FACING_FRONT)found=true;
   }
   status.setText(found?"Front camera detected. Face enrollment, matching and liveness SDK are not integrated. No image captured.":"No front camera detected.");
  }catch(Exception e){status.setText("Camera capability could not be checked. No image captured.");}
 }
 @Override protected void onResume(){super.onResume();active=true;update();}
 @Override protected void onPause(){active=false;stopNfc();if(!busy)trial.clear();super.onPause();}
 @Override protected void onDestroy(){active=false;stopNfc();if(!busy)trial.clear();worker.shutdown();super.onDestroy();}
}
