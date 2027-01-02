package com.hasani.attendance.test;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.text.InputType;
import android.text.Editable;
import android.text.TextWatcher;
import android.widget.*;
import java.util.List;
import java.util.ArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class AdminActivity extends Activity {
  private static final int BG=0xff09182a,PANEL=0xff13293f,INK=0xffebf5ff,MUTED=0xffa5bcd2,TEAL=0xff5de3cb,GOLD=0xfffbca7c;
  private final ExecutorService worker=Executors.newSingleThreadExecutor();
  private final AdminDirectory api=new AdminDirectory();
  private AdminDirectory.Session session;
  private AdminDirectory.Roster roster;
  private AdminDirectory.Branch selectedBranch;
  private AdminDirectory.Employee selectedEmployee;
  private long generation=0;
  private boolean busy=false;
  private LinearLayout root,loginPanel,setupPanel,employeeRows,selectedPanel,dualEnrollmentGuide;
  private EditText username,password,search;
  private TextView status,summary,selectedInfo,readerStatus;
  private LinearLayout readerPanel;
  private Button localMode,externalMode,checkReader;
  private boolean externalSetup=false;
  private Button connect,refresh,logout,register,pilot,reviewPending;
  private PendingPunchStore queueStore;
  private static final String KEY_ALIAS="hasani_pilot_HED2073_v11";
  private android.os.CancellationSignal cancellation;
  private Spinner branch;
  @Override public void onCreate(Bundle state){
    super.onCreate(state);
    queueStore=new PendingPunchStore(this);
    getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE,WindowManager.LayoutParams.FLAG_SECURE);
    ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BG);
    LinearLayout outer=new LinearLayout(this);outer.setOrientation(LinearLayout.VERTICAL);outer.setGravity(Gravity.CENTER_HORIZONTAL);outer.setPadding(dp(18),dp(24),dp(18),dp(24));scroll.addView(outer);
    if(android.os.Build.VERSION.SDK_INT>=35)outer.setOnApplyWindowInsetsListener((v,w)->{android.graphics.Insets x=w.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout());v.setPadding(dp(18)+x.left,dp(24)+x.top,dp(18)+x.right,dp(24)+x.bottom);return w;});
    root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);outer.addView(root,new LinearLayout.LayoutParams(Math.min(dp(600),getResources().getDisplayMetrics().widthPixels-dp(36)),-2));
    ImageView logo=new ImageView(this);logo.setImageResource(getResources().getIdentifier("hasani_books_logo","drawable",getPackageName()));logo.setContentDescription("Hasani Books");logo.setScaleType(ImageView.ScaleType.FIT_CENTER);logo.setPadding(dp(12),dp(8),dp(12),dp(8));logo.setBackground(background(Color.WHITE,12));root.addView(logo,new LinearLayout.LayoutParams(-1,dp(70)));
    gap(root,txt("Employee Registration Studio • V6.3",24,INK,true),14);
    gap(root,txt("Enterprise Ultra • Live payroll directory",13,MUTED,false),5);
    Button back=button("Return to attendance",0xff293f57,INK);gap(root,back,12);back.setOnClickListener(v->finish());
    status=txt("Sign in using your existing payroll administrator account.",14,MUTED,false);gap(root,status,12);
    loginPanel=panel();gap(root,loginPanel,12);
    loginPanel.addView(txt("Admin login",20,INK,true));
    username=field("Administrator username",false);gap(loginPanel,username,10);
    password=field("Password",true);gap(loginPanel,password,8);
    connect=button("Sign in & load branches",TEAL,BG);gap(loginPanel,connect,12);
    connect.setOnClickListener(v->{String u=username.getText().toString().trim(),p=password.getText().toString();if(u.isEmpty()||p.isEmpty()){status.setText("Enter your existing admin username and password.");return;}password.setText("");login(u,p);});
    setupPanel=panel();gap(root,setupPanel,12);
    reviewPending=button("Review pending HED2073 punch",0xff78434a,INK);gap(setupPanel,reviewPending,8);
    reviewPending.setOnClickListener(v->reviewQueuedPunch());
    setupPanel.addView(txt("Enrollment mode",19,INK,true));
    localMode=button("Android built-in • HED2073 pilot",TEAL,BG);gap(setupPanel,localMode,8);
    externalMode=button("External reader • dual-thumb setup",0xff293f57,INK);gap(setupPanel,externalMode,8);
    localMode.setOnClickListener(v->switchMode(false));externalMode.setOnClickListener(v->switchMode(true));
    readerPanel=panel();gap(setupPanel,readerPanel,12);
    readerPanel.addView(txt("Fingerprint & credential readiness",18,INK,true));
    gap(readerPanel,txt("Browse active employees. Fingerprint and face matching require verified SDKs. PIN and NFC enrollment acceptance is separate from live payroll.",13,MUTED,false),6);
    readerStatus=txt("No reader check performed.",13,MUTED,false);gap(readerPanel,readerStatus,8);
    checkReader=button("Check connected USB devices",0xff293f57,INK);gap(readerPanel,checkReader,8);checkReader.setOnClickListener(v->checkUsbDevices());
    Button as608Lab=button("AS608 reader lab • test only",0xff293f57,GOLD);gap(readerPanel,as608Lab,8);as608Lab.setOnClickListener(v->{if(!busy&&session!=null&&externalSetup)startActivity(new android.content.Intent(this,As608LabActivity.class));});
    readerPanel.setVisibility(View.GONE);
    gap(setupPanel,txt("Select branch",19,INK,true),16);
    branch=new Spinner(this);branch.setBackground(background(0xff293f57,9));gap(setupPanel,branch,9);
    summary=txt("",13,MUTED,false);gap(setupPanel,summary,8);
    search=field("Search employee name or ID",false);gap(setupPanel,search,12);search.setVisibility(View.GONE);
    search.addTextChangedListener(new TextWatcher(){public void beforeTextChanged(CharSequence t,int st,int c,int a){} public void onTextChanged(CharSequence t,int st,int b,int c){renderEmployees();}public void afterTextChanged(Editable e){}});
    branch.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){
      public void onItemSelected(AdapterView<?> p,View v,int i,long id){selectedBranch=roster!=null&&i>0&&i<=roster.branches.size()?roster.branches.get(i-1):null;selectedEmployee=externalSetup?null:pilotEmployee(selectedBranch);search.setText("");showSelected();renderEmployees();}
      public void onNothingSelected(AdapterView<?> p){selectedBranch=null;selectedEmployee=null;showSelected();renderEmployees();}
    });
    selectedPanel=panel();gap(setupPanel,selectedPanel,10);
    selectedPanel.addView(txt("Selected employee",18,INK,true));
    selectedInfo=txt("",14,MUTED,false);gap(selectedPanel,selectedInfo,8);
    dualEnrollmentGuide=DualThumbGuide.create(this,true);gap(selectedPanel,dualEnrollmentGuide,10);dualEnrollmentGuide.setVisibility(View.GONE);
    Button methods=button("PIN / NFC / Face readiness tests",0xff293f57,GOLD);gap(selectedPanel,methods,8);methods.setOnClickListener(v->{if(!busy&&session!=null)startActivity(new android.content.Intent(this,MethodsActivity.class));});
    register=button("Register Android fingerprint • HED2073",TEAL,BG);gap(selectedPanel,register,10);
    register.setOnClickListener(v->{
      if(externalSetup){showV90EnrollmentPreview();return;}
      if(!canRegisterPilot())return;
      new AlertDialog.Builder(this).setTitle("Register HED2073 • Android sensor")
        .setMessage("Confirm only HED2073's biometrics are enrolled on this personal Android device. Android verifies an enrolled biometric; it cannot identify a specific finger. No external fingerprint reader is required. Existing payroll attendance will not be changed.")
        .setNegativeButton("Cancel",null).setPositiveButton("Verify & register",(d,w)->beginRegistration()).show();
    });
    pilot=button("Copy device public key (Render setup)",0xff293f57,INK);gap(selectedPanel,pilot,8);
    pilot.setOnClickListener(v->{if(!canRegisterPilot())return;try{
      ensureKey();
      ((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(android.content.ClipData.newPlainText("Attendance device public key",publicKey()));
      status.setText("Public key copied. Use existing Render ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY if this key has changed.");
    }catch(Exception e){status.setText("Device key unavailable. Check enrolled biometrics.");}});
    employeeRows=new LinearLayout(this);employeeRows.setOrientation(LinearLayout.VERTICAL);gap(setupPanel,employeeRows,12);employeeRows.setVisibility(View.GONE);
    refresh=button("Refresh live directory",0xff293f57,INK);gap(setupPanel,refresh,12);refresh.setOnClickListener(v->reload());
    logout=button("Sign out administrator",0xff78434a,INK);gap(setupPanel,logout,8);logout.setOnClickListener(v->signOut("Administrator session closed."));
    setContentView(scroll);update();
  }
  int dp(float n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
  GradientDrawable background(int c,int r){GradientDrawable g=new GradientDrawable();g.setColor(c);g.setCornerRadius(dp(r));return g;}
  TextView txt(String s,int size,int c,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(c);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
  void gap(LinearLayout l,View v,int top){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(top);l.addView(v,p);}
  LinearLayout panel(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setPadding(dp(14),dp(14),dp(14),dp(14));l.setBackground(RoyalGoldArt.metalCard(getResources().getDisplayMetrics().density));return l;}
  Button button(String label,int c,int fg){Button b=new Button(this);b.setText(label);b.setTextColor(fg);b.setAllCaps(false);b.setTypeface(Typeface.DEFAULT,Typeface.BOLD);b.setTextSize(14);b.setMinimumHeight(dp(48));b.setMinHeight(dp(48));b.setBackground(background(c,10));return b;}
  EditText field(String hint,boolean secret){EditText e=new EditText(this);e.setSingleLine();e.setTextColor(INK);e.setHintTextColor(MUTED);e.setHint(hint);e.setInputType(InputType.TYPE_CLASS_TEXT|(secret?InputType.TYPE_TEXT_VARIATION_PASSWORD:0));e.setSaveEnabled(false);e.setPadding(dp(12),dp(12),dp(12),dp(12));e.setBackground(background(BG,9));return e;}
  void enable(View v,boolean e){v.setEnabled(e);v.setAlpha(e?1f:.5f);}
  void update(){
    boolean signed=session!=null;loginPanel.setVisibility(signed?View.GONE:View.VISIBLE);setupPanel.setVisibility(signed?View.VISIBLE:View.GONE);
    reviewPending.setVisibility(signed&&queueStore.hasPending()?View.VISIBLE:View.GONE);enable(reviewPending,signed&&!busy);
    enable(connect,!busy);enable(refresh,!busy&&signed);enable(branch,!busy&&signed);enable(search,!busy&&signed);
    enable(localMode,!busy&&signed&&externalSetup);enable(externalMode,!busy&&signed&&!externalSetup);
    localMode.setBackground(background(externalSetup?0xff293f57:TEAL,10));localMode.setTextColor(externalSetup?INK:BG);
    externalMode.setBackground(background(externalSetup?TEAL:0xff293f57,10));externalMode.setTextColor(externalSetup?BG:INK);
    readerPanel.setVisibility(externalSetup?View.VISIBLE:View.GONE);enable(checkReader,!busy&&signed&&externalSetup);
    search.setVisibility(externalSetup?View.VISIBLE:View.GONE);employeeRows.setVisibility(externalSetup?View.VISIBLE:View.GONE);
    showSelected();
  }
  private boolean canRegisterPilot(){
    return !busy&&!queueStore.hasPending()&&EnrollmentPolicy.mayRegisterLocal(session!=null,externalSetup,
        selectedBranch!=null&&selectedBranch.active,selectedBranch==null?null:selectedBranch.id,
        selectedEmployee!=null&&selectedEmployee.active,selectedEmployee==null?null:selectedEmployee.id,
        selectedEmployee==null?null:selectedEmployee.branch);
  }
  private void reviewQueuedPunch(){
    if(busy||session==null)return;
    final AdminDirectory.Session admin=session;
    busy=true;final long g=++generation;update();
    worker.execute(()->{
      try{
        final PendingPunchStore.Entry entry=queueStore.read();
        runOnUiThread(()->{
          if(!valid(g)||session!=admin)return;
          busy=false;update();
          if(entry==null){status.setText("No pending punch remains.");return;}
          new AlertDialog.Builder(this).setTitle("Review captured attendance")
            .setMessage("HED2073 • "+entry.action+"\n"+entry.day+" "+entry.time+" MYT\nReference: "+entry.id+
              "\n\nCheck the existing payroll record and reconcile manually if needed. This acknowledgement does NOT create or edit a payroll punch. It records an administrator review and prevents this queued proof from posting later.")
            .setNegativeButton("Keep pending",null)
            .setPositiveButton("I reviewed payroll",(d,w)->confirmQueueReview(admin,entry)).show();
        });
      }catch(Exception e){runOnUiThread(()->{if(valid(g)){busy=false;status.setText("Unable to read encrypted pending attendance. Preserve device data and contact HQ.");update();}});}
    });
  }
  private void confirmQueueReview(AdminDirectory.Session admin,PendingPunchStore.Entry entry){
    if(busy||session!=admin)return;
    busy=true;final long g=++generation;status.setText("Recording administrator review…");update();
    worker.execute(()->{
      try{
        org.json.JSONObject receipt=PayrollApi.https("/api/attendance-pilot/queue-review",admin.token,entry.proof().put("acknowledge","REVIEWED_IN_PAYROLL"));
        if(!entry.matches(receipt))throw new SecurityException("Review receipt mismatch");
        queueStore.clearConfirmed(entry,receipt);
        runOnUiThread(()->{if(valid(g)){busy=false;status.setText("COMMITTED".equals(receipt.optString("outcome"))?"Payroll had already accepted this punch. Pending record cleared.":"Review recorded. Pending record cleared; no payroll attendance was changed.");update();}});
      }catch(Exception e){runOnUiThread(()->failure(g,e));}
    });
  }
  private void switchMode(boolean external){
    if(busy||session==null||externalSetup==external)return;
    externalSetup=external;selectedEmployee=null;search.setText("");readerStatus.setText("No reader check performed.");
    if(!external){if(roster!=null)applyRoster(roster);else reload();return;}
    renderEmployees();update();
  }
  private void checkUsbDevices(){
    if(busy||session==null||!externalSetup)return;
    try{
      android.hardware.usb.UsbManager manager=(android.hardware.usb.UsbManager)getSystemService(USB_SERVICE);
      if(manager==null||!getPackageManager().hasSystemFeature(android.content.pm.PackageManager.FEATURE_USB_HOST)){
        readerStatus.setText("USB host capability is unavailable on this device. External enrollment remains unavailable.");return;
      }
      java.util.List<android.hardware.usb.UsbDevice> devices=new ArrayList<>(manager.getDeviceList().values());
      if(devices.isEmpty()){readerStatus.setText("No USB devices detected. Connect the reader through USB OTG and check again.");return;}
      devices.sort(java.util.Comparator.comparingInt(android.hardware.usb.UsbDevice::getVendorId).thenComparingInt(android.hardware.usb.UsbDevice::getProductId));
      StringBuilder display=new StringBuilder("Attached USB devices (not verified as fingerprint scanners):");
      for(android.hardware.usb.UsbDevice device:devices)display.append(String.format(java.util.Locale.ROOT,"\nVID %04X • PID %04X",device.getVendorId(),device.getProductId()));
      display.append("\nUse the AS608 reader lab for supervised CP2102 tests. Production fingerprint enrollment remains disabled.");
      readerStatus.setText(display.toString());
    }catch(RuntimeException ex){readerStatus.setText("Could not inspect USB devices. Enrollment remains unavailable.");}
  }
  void login(String u,String p){
    if(busy)return;busy=true;long g=++generation;status.setText("Verifying administrator login…");update();
    worker.execute(()->{try{
      AdminDirectory.Session s=api.login(u,p);AdminDirectory.Roster r=api.roster(s);
      runOnUiThread(()->{if(!valid(g))return;session=s;busy=false;applyRoster(r);});
    }catch(Exception e){runOnUiThread(()->failure(g,e));}});
  }
  void reload(){if(busy||session==null)return;busy=true;long g=++generation;AdminDirectory.Session s=session;
    selectedBranch=null;selectedEmployee=null;roster=null;employeeRows.removeAllViews();summary.setText("Refreshing…");status.setText("Refreshing live payroll directory…");update();
    worker.execute(()->{try{AdminDirectory.Roster r=api.roster(s);runOnUiThread(()->{if(!valid(g))return;busy=false;applyRoster(r);});}catch(Exception e){runOnUiThread(()->failure(g,e));}});
  }
  boolean valid(long g){return !isDestroyed()&&g==generation;}
  void applyRoster(AdminDirectory.Roster r){
    roster=r;selectedEmployee=null;selectedBranch=null;search.setText("");
    List<String> labels=new ArrayList<>();labels.add("Choose a branch");for(AdminDirectory.Branch b:r.branches)labels.add(b.toString());
    ArrayAdapter<String> adapter=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,labels);adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);branch.setAdapter(adapter);
    int pilotIndex=0;
    for(int i=0;i<r.branches.size();i++){if(pilotEmployee(r.branches.get(i))!=null){pilotIndex=i+1;break;}}
    if(pilotIndex>0&&!externalSetup){selectedBranch=r.branches.get(pilotIndex-1);selectedEmployee=pilotEmployee(selectedBranch);}
    branch.setSelection(externalSetup?0:pilotIndex);

    status.setText("Connected • "+(session.name.isEmpty()?"Administrator":session.name)+" • "+r.branches.size()+" branches"+(r.possiblyTruncated?" • Directory capped at 500 records":""));
    renderEmployees();update();
  }
  AdminDirectory.Employee pilotEmployee(AdminDirectory.Branch b){
    if(roster==null||b==null)return null;
    for(AdminDirectory.Employee e:roster.filter(b,""))if("HED2073".equalsIgnoreCase(e.id))return e;
    return null;
  }
  void renderEmployees(){
    if(employeeRows==null||summary==null)return;
    employeeRows.removeAllViews();if(roster==null||selectedBranch==null){summary.setText("Choose a branch to load its employees.");return;}
    List<AdminDirectory.Employee> list=new ArrayList<>();
    AdminDirectory.Employee employee=pilotEmployee(selectedBranch);
    if(externalSetup){
      if(selectedBranch.active)for(AdminDirectory.Employee e:roster.filter(selectedBranch,search.getText().toString()))
        if(EnrollmentPolicy.eligibleEmployee(selectedBranch.active,selectedBranch.id,e.active,e.id,e.branch))list.add(e);
      summary.setText(selectedBranch.active?list.size()+" active matching employees • enrollment not enabled"+(roster.possiblyTruncated?" • directory may be incomplete":""):"Inactive branch • enrollment unavailable");
    }else{
      if(employee!=null)list.add(employee);
      summary.setText(employee==null?"HED2073 is not assigned to this branch. Select the correct branch.":"Android built-in sensor • HED2073 only");
    }
    if(list.isEmpty())return;
    for(AdminDirectory.Employee e:list){
      Button b=button(e.name+"\n"+e.id+" • "+(e.active?"Active":"Inactive / status unknown"),0xff293f57,INK);b.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);b.setPadding(dp(10),dp(8),dp(10),dp(8));gap(employeeRows,b,7);
      b.setOnClickListener(v->{if(busy||session==null)return;selectedEmployee=e;showSelected();selectedPanel.requestFocus();selectedPanel.post(()->selectedPanel.requestRectangleOnScreen(new android.graphics.Rect(0,0,selectedPanel.getWidth(),selectedPanel.getHeight()),false));});
    }
  }
  void showSelected(){
    if(selectedPanel==null)return;
    boolean visible=session!=null&&selectedBranch!=null&&selectedEmployee!=null;
    selectedPanel.setVisibility(visible?View.VISIBLE:View.GONE);
    if(!visible)return;
    dualEnrollmentGuide.setVisibility(externalSetup?View.VISIBLE:View.GONE);
    selectedInfo.setText(selectedEmployee.name+"\n"+selectedEmployee.id+" • "+selectedBranch.name+"\n"+(externalSetup?"Central registration candidate • fingerprint / face pending • PIN/NFC acceptance only":"Built-in Android biometric sensor • HED2073 only"));
    register.setText(externalSetup?"V9.0 dual-thumb enrollment preview":"Register Android fingerprint • HED2073");
    enable(register,externalSetup?canPreviewV90():canRegisterPilot());
    enable(pilot,canRegisterPilot());pilot.setVisibility(!externalSetup&&canRegisterPilot()?View.VISIBLE:View.GONE);
  }
  private boolean canPreviewV90(){
    return !busy&&session!=null&&externalSetup&&selectedBranch!=null&&selectedEmployee!=null&&
      EnrollmentPolicy.eligibleEmployee(selectedBranch.active,selectedBranch.id,selectedEmployee.active,selectedEmployee.id,selectedEmployee.branch);
  }
  private void showV90EnrollmentPreview(){
    if(!canPreviewV90())return;
    LinearLayout content=new LinearLayout(this);content.setOrientation(LinearLayout.VERTICAL);
    content.setPadding(dp(20),dp(12),dp(20),dp(12));
    gap(content,txt("V9.0 • Enrollment preview only",18,GOLD,true),4);
    gap(content,txt(selectedEmployee.name+" • "+selectedEmployee.id+"\\n"+selectedBranch.name,16,INK,true),10);
    gap(content,txt("1. RIGHT THUMB — MAIN IN / OUT\\nNot enrolled",15,INK,true),16);
    gap(content,txt("2. LEFT THUMB — BREAK IN / OUT\\nNot enrolled",15,INK,true),16);
    gap(content,txt("3. Verify both fingerprints\\nHardware verification pending",15,MUTED,false),16);
    gap(content,txt("4. Activate enrollment\\nDisabled — production authorization required",15,GOLD,true),16);
    gap(content,txt("Preview only. No fingerprint template, employee binding or payroll record is written.",13,MUTED,false),12);
    content.setBackgroundColor(BG);
    new AlertDialog.Builder(this).setTitle("Dual-thumb registration studio").setView(content).setPositiveButton("Close",null).show();
  }
  private java.security.KeyStore keyStore() throws Exception {
    java.security.KeyStore k=java.security.KeyStore.getInstance("AndroidKeyStore");k.load(null);return k;
  }
  private void ensureKey() throws Exception {
    if(keyStore().containsAlias(KEY_ALIAS))return;
    android.security.keystore.KeyGenParameterSpec.Builder spec=new android.security.keystore.KeyGenParameterSpec.Builder(KEY_ALIAS,android.security.keystore.KeyProperties.PURPOSE_SIGN)
      .setAlgorithmParameterSpec(new java.security.spec.ECGenParameterSpec("secp256r1"))
      .setDigests(android.security.keystore.KeyProperties.DIGEST_SHA256).setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
    if(android.os.Build.VERSION.SDK_INT>=30)spec.setUserAuthenticationParameters(0,android.security.keystore.KeyProperties.AUTH_BIOMETRIC_STRONG);
    else spec.setUserAuthenticationValidityDurationSeconds(-1);
    java.security.KeyPairGenerator gen=java.security.KeyPairGenerator.getInstance("EC","AndroidKeyStore");gen.initialize(spec.build());gen.generateKeyPair();
  }
  private String publicKey()throws Exception{return android.util.Base64.encodeToString(keyStore().getCertificate(KEY_ALIAS).getPublicKey().getEncoded(),android.util.Base64.NO_WRAP);}
  private void beginRegistration(){
    if(!canRegisterPilot())return;
    final AdminDirectory.Session admin=session;final String branchId=selectedBranch.id;
    busy=true;long g=++generation;status.setText("Requesting secure device registration…");update();
    worker.execute(()->{try{
      ensureKey();
      String challenge=PayrollApi.https("/api/attendance-pilot/register-challenge",admin.token,new org.json.JSONObject().put("employeeId","HED2073").put("branchId",branchId).put("publicKey",publicKey())).getString("challenge");
      runOnUiThread(()->{if(valid(g))verifyRegistration(g,admin,branchId,challenge);});
    }catch(Exception e){runOnUiThread(()->failure(g,e));}});
  }
  private void verifyRegistration(long g,AdminDirectory.Session admin,String branchId,String challenge){
    try{
      java.security.Signature sig=java.security.Signature.getInstance("SHA256withECDSA");sig.initSign((java.security.PrivateKey)keyStore().getKey(KEY_ALIAS,null));
      cancellation=new android.os.CancellationSignal();
      android.hardware.biometrics.BiometricPrompt.Builder b=new android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle("Register HED2073").setSubtitle("Use the Android built-in fingerprint sensor").setNegativeButton("Cancel",getMainExecutor(),(d,w)->registrationError(g,"Registration cancelled."));
      if(android.os.Build.VERSION.SDK_INT>=30)b.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG);
      b.build().authenticate(new android.hardware.biometrics.BiometricPrompt.CryptoObject(sig),cancellation,getMainExecutor(),new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
        @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult result){
          if(!valid(g)||!busy)return;
          try{
            if(android.os.Build.VERSION.SDK_INT>=30&&result.getAuthenticationType()!=android.hardware.biometrics.BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC)throw new SecurityException();
            java.security.Signature signed=result.getCryptoObject().getSignature();signed.update(challenge.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            String proof=android.util.Base64.encodeToString(signed.sign(),android.util.Base64.NO_WRAP);
            worker.execute(()->{try{
              org.json.JSONObject r=PayrollApi.https("/api/attendance-pilot/register",admin.token,new org.json.JSONObject().put("challenge",challenge).put("signature",proof));
              if(!r.optBoolean("ok")||!"HED2073".equals(r.optString("employeeId"))||!branchId.equals(r.optString("branchId"))||r.optString("deviceToken").isEmpty())throw new SecurityException();
              runOnUiThread(()->{if(!valid(g))return;
                boolean saved=getSharedPreferences("pilot_HED2073_v11",MODE_PRIVATE).edit().putString("device_token_v19",r.optString("deviceToken")).putLong("device_expires_v19",r.optLong("expires")).putBoolean("linked",true).commit();
                if(!saved){registrationError(g,"Device registration could not be stored. Retry.");return;}
                busy=false;session=null;setResult(RESULT_OK);finish();
              });
            }catch(Exception e){runOnUiThread(()->failure(g,e));}});
          }catch(Exception e){registrationError(g,"Biometric signature failed. Nothing registered.");}
        }
        @Override public void onAuthenticationError(int code,CharSequence message){registrationError(g,"Fingerprint verification cancelled or unavailable.");}
        @Override public void onAuthenticationFailed(){if(valid(g))status.setText("Fingerprint not recognized. Try again.");}
      });
    }catch(Exception e){registrationError(g,"Biometric key unavailable. Check your device enrollment.");}
  }
  private void registrationError(long g,String message){if(!valid(g))return;busy=false;status.setText(message);update();}
  void failure(long g,Exception ex){
    if(!valid(g))return;busy=false;
    if(ex instanceof PayrollApi.Failure){PayrollApi.Failure f=(PayrollApi.Failure)ex;if(f.code==401||f.code==403){signOut(f.getMessage());return;}status.setText(f.getMessage());}
    else status.setText("Unable to reach payroll. Check internet and try again.");
    update();
  }
  void signOut(String message){generation++;if(cancellation!=null)cancellation.cancel();session=null;externalSetup=false;roster=null;selectedBranch=null;selectedEmployee=null;busy=false;if(password!=null)password.setText("");if(employeeRows!=null)employeeRows.removeAllViews();if(search!=null)search.setText("");if(branch!=null)branch.setAdapter(null);status.setText(message);update();}
  @Override public void onStop(){super.onStop();signOut("Administrator locked. Sign in again.");}
  @Override public void onDestroy(){generation++;session=null;roster=null;worker.shutdownNow();super.onDestroy();}
}

