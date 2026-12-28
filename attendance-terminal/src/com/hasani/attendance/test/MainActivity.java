package com.hasani.attendance.test;

import android.app.Activity;
import android.app.AlertDialog;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.fingerprint.FingerprintManager;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.EditText;
import android.text.InputType;
import java.time.YearMonth;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.FutureTask;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ExecutionException;
import org.json.JSONArray;
import org.json.JSONObject;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.time.ZonedDateTime;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.LocalDateTime;
import java.security.KeyStore;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.PrivateKey;
import java.security.SecureRandom;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

public final class MainActivity extends Activity {
    private final int BG=0xff0a1422, PANEL=0xff182a3e, INK=0xfff5f8ff,
      MUTED=0xffbacce5, TEAL=0xff39e992, AMBER=0xffffcf70, GOLD=0xff36e8f4; // legacy accent identifier: electric cyan
    private static final int DIAMOND_ACCENT=0xffe6c88b;
    private static final String DESIGN_EDITION="V10.1";
    private final Handler handler=new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private TextView time, date, device, feedback, state, history, linkStatus;
    private Button bioTest, enroll, in, out, reset, link, unlink, mainTab, breakTab;
    private final Button[] breakButtons=new Button[6];
    private final TextView[] breakTimes=new TextView[3];
    private LinearLayout mainPanel, breakPanel, managementPanel, tabs, matchCard;
    private ImageView matchPhoto;
    private TextView matchBreakBalance;
    private TextView matchBalanceTitle,matchBalanceDetails,matchBalanceSource,matchNet,clockPeriod;
    private LinearLayout balanceCard;
    private android.widget.ProgressBar balanceProgress;
    private android.animation.ObjectAnimator sensorPulse;
    private static final long BREAK_BALANCE_VISIBLE_MS=3000L;
    private long balanceVisibleUntil;
    private String installedVersion(){try{return "V"+getPackageManager().getPackageInfo(getPackageName(),0).versionName;}catch(Exception e){return "Version unavailable";}}
    private android.view.ViewTreeObserver.OnPreDrawListener balanceDrawListener;
    private void cancelBalanceDraw(){
      if(balanceDrawListener!=null&&balanceCard!=null){
        android.view.ViewTreeObserver observer=balanceCard.getViewTreeObserver();
        if(observer.isAlive())observer.removeOnPreDrawListener(balanceDrawListener);
      }
      balanceDrawListener=null;
    }
    private final Runnable hideBreakBalance=()->{
      if(balanceCard!=null)balanceCard.setVisibility(View.GONE);
      if(matchBreakBalance!=null)matchBreakBalance.setText("");
      if(matchBalanceTitle!=null)matchBalanceTitle.setText("");
      if(matchBalanceDetails!=null)matchBalanceDetails.setText("");
      if(matchBalanceSource!=null)matchBalanceSource.setText("");
      if(balanceProgress!=null)balanceProgress.setProgress(0);
    };
    private TextView matchName, matchDetails, photoNotice, matchId, matchAction, returnHint, matchHeadline, matchSaveStatus, queueStatus;
    private LinearLayout royalClock, matchIdentity, dualThumbGuide;
    private TextView captureState, lastCaptureStatus, matchSymbol;
    private Button intentMain,intentBreak;
    private View heroDivider;
    private LinearLayout kioskFooter;
    private String selectedIntent="";
    private android.widget.ProgressBar captureProgress;
    private android.widget.FrameLayout matchPhotoFrame;
    private boolean royalWide;
    private boolean matchVisible=false;
    private boolean smartFlow=false;
    private Button scanButton, onlineFallback;
    private final Button[] terminalActions=new Button[8];
    private final TextView[] terminalTimes=new TextView[8];
    private TextView timelineText, terminalConnection, profileSummary;
    private LinearLayout terminalPanel, timelinePanel, profilePanel;
    private JSONArray smartChoices;
    private long statusReceived;
    private boolean confirmedStatus;
    private boolean choosingAction;
    private JSONObject insights;
    private long insightReceived;
    private LinearLayout insightPanel;
    private TextView shiftInfo,breakInfo,warningsInfo;
    private android.speech.tts.TextToSpeech speech;
    private boolean speechReady=false;
    private Button homeButton, managementButton;
    private boolean actionSelected=false, managementOpen=false;
    private final Runnable returnToClock=this::returnAfterPunch;
    private final Runnable deferredRefresh=this::refreshAfterPunch;
    private final ExecutorService statusWorker=Executors.newSingleThreadExecutor();
    private TextView mainStatus;
    private boolean showingBreak=false, liveMode=true;
    private LocalDate liveDate;
    private JSONObject liveRow;
    private boolean liveCanCreate=false;
    private boolean testWindow=false;
    private JSONArray serverActions=null;
    private Button liveToggle,copyKey;
    private TextView modeStatus;
    private static final String[] LIVE_FIELDS={"check_in","check_out","morning_in","morning_out","afternoon_in","afternoon_out","overtime_in","overtime_out"};
    private final PayrollApi payrollApi=new PayrollApi();
    private final ExecutorService payrollWorker=Executors.newSingleThreadExecutor();
    // Prefetch is read-only: the server still decides the action again before committing.
    private final ExecutorService challengeWorker=Executors.newSingleThreadExecutor();
    private PreparedChallenge preparedChallenge;
    private PendingPunchStore queueStore;
    private final ExecutorService telemetryWorker=Executors.newSingleThreadExecutor();
    private final java.util.concurrent.atomic.AtomicBoolean telemetryBusy=new java.util.concurrent.atomic.AtomicBoolean(false);
    private final ExecutorService queueWorker=Executors.newSingleThreadExecutor();
    // Local biometric proof never waits on either payroll or sync HTTP workers.
    private final ExecutorService captureWorker=Executors.newSingleThreadExecutor();
    private boolean queuePending,queueSyncBusy,queueGrantReady;
    private volatile boolean queueEncryptionReady=false,queueEncryptionFailed=false;
    private String warmStatus="Preparing secure instant capture…";
    private String queueMessage="",pendingMatchId="";
    private JSONObject cachedProfile;
    private android.graphics.Bitmap cachedPhoto;
    private PayrollApi.Session cachedProfileSession;
    private String cachedProfileDay="";
    private long profileCachedAt,profileEpoch,nextProfileAt;
    private boolean profileLoading;
    private static final long PROFILE_TTL_MS=120000,PROFILE_REFRESH_MS=60000;
    private final Runnable queueTicker=new Runnable(){public void run(){if(!isDestroyed()){syncPendingPunch();handler.postDelayed(this,QueuedPunchProtocol.SYNC_INTERVAL_MS);}}};
    private final ExecutorService profileWorker=Executors.newSingleThreadExecutor();
    private Future<PreparedChallenge> warmingFuture;
    private PayrollApi.Session warmingSession;
    private long warmingEpoch;
    private boolean warmingChallenge;
    private long nextWarmAt, warmEpoch, cooldownUntil;
    private static final class PreparedChallenge {
      final PayrollApi.Session session; final String action,challenge,day,grant,grantId; final long requestedAt,receivedAt,serverAt;
      final JSONObject breakSnapshot,departureSnapshot;
      PreparedChallenge(PayrollApi.Session s,String a,String c,String d,long at){this(s,a,c,d,at,0,0,"","",null,null);}
      PreparedChallenge(PayrollApi.Session s,String a,String c,String d,long at,long received,long server,String g,String id,JSONObject snapshot,JSONObject departure){
        session=s;action=a;challenge=c;day=d;requestedAt=at;receivedAt=received;serverAt=server;grant=g;grantId=id;breakSnapshot=snapshot;departureSnapshot=departure;
      }
      boolean queueUsable(long verifiedAt){return !grant.isEmpty()&&QueuedPunchProtocol.captureMillis(serverAt,receivedAt,verifiedAt,day)>0;}
    }
    private PayrollApi.Session payrollSession;
    private boolean payrollBusy=false;
    private static final long STATUS_REFRESH_MS=60000, STATUS_RETRY_MS=30000;
    private long nextStatusAttemptAt;
    private long payrollEpoch=0;
    private YearMonth payrollMonth=YearMonth.now(PunchRules.ZONE);
    private TextView payrollStatus,payrollPeriod;
    private LinearLayout payrollRows;
    private Button payrollLogin,payrollLogout,payrollRefresh,payrollPrev,payrollNext,queueRetry;
    private TextView queueRecoveryInfo;
    private String lastMinute="";
    private static final String DAILY_PREFIX="v13_day_";
    private static final DateTimeFormatter DATE_FORMAT=DateTimeFormatter.ofPattern("dd MMM yyyy  HH:mm:ss",Locale.ENGLISH);
    private static final String EMPLOYEE="HED2073", KEY_ALIAS="hasani_pilot_HED2073_v11";
    private boolean busy=false, foreground=false;
    private CancellationSignal cancellation;
    private long generation=0;
    private final Runnable ticker=new Runnable(){public void run(){if(foreground){updateClock();updateInsights();ZonedDateTime n=now();String minute=n.toLocalDate()+" "+n.getHour()+":"+n.getMinute();if(!minute.equals(lastMinute)){lastMinute=minute;refresh();}warmChallenge();warmProfile();maybeRefreshPayrollStatus();updateCapturePanel();handler.postDelayed(this,1000);}}};
    @Override public void onCreate(Bundle b){
      super.onCreate(b);
      getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON|android.view.WindowManager.LayoutParams.FLAG_SECURE);
      prefs=getSharedPreferences("pilot_HED2073_v11",MODE_PRIVATE);
      queueStore=new PendingPunchStore(this);
      queuePending=queueStore.hasPending();
      queueMessage=queuePending?"Pending attendance • automatic sync":"";
      queueWorker.execute(()->{
        try{queueStore.prepare();queueEncryptionReady=true;android.util.Log.i("HasaniPunchLatency","queue_storage_state=READY");}
        catch(Exception ignored){queueEncryptionReady=false;queueEncryptionFailed=true;android.util.Log.w("HasaniPunchLatency","queue_storage_state=ERROR");}
        runOnUiThread(()->{if(!isDestroyed())showTab();});
      });
      migrateLegacy();
      ScrollView scroll=new ScrollView(this);
      scroll.setFillViewport(true);scroll.setBackground(new SapphireTerminalArt());scroll.setVerticalScrollBarEnabled(false);
      getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);
      getWindow().getDecorView().setSystemUiVisibility(0);
      LinearLayout outer=new LinearLayout(this);outer.setGravity(Gravity.CENTER);outer.setOrientation(LinearLayout.VERTICAL);
      android.content.res.Configuration cfg=getResources().getConfiguration();
      final boolean wide=TerminalPresentation.tabletLayout(cfg.screenWidthDp,cfg.screenHeightDp);
      final int heroHeight=TerminalPresentation.tabletHeroHeight(cfg.screenHeightDp);
      royalWide=wide;
      final float density=getResources().getDisplayMetrics().density;
      final int side=dp(wide?24:18);
      int top=dp(wide?12:12), bottom=dp(wide?12:16);
      if(Build.VERSION.SDK_INT>=35){
        outer.setOnApplyWindowInsetsListener((v,w)->{
          android.graphics.Insets sys=w.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout());
          v.setPadding(side+sys.left,top+sys.top,side+sys.right,bottom+sys.bottom);return w;
        });
      }
      outer.setPadding(side,top,side,bottom);scroll.addView(outer);
      LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);
      // Let Android measure the actual remaining width after system insets.
      outer.addView(root,new LinearLayout.LayoutParams(-1,-2));
      final int maxRootWidth=dp(wide?1280:560);
      outer.addOnLayoutChangeListener((v,l,t,r,bb,ol,ot,or,ob)->{
        int available=Math.max(1,r-l-outer.getPaddingLeft()-outer.getPaddingRight());
        int target=Math.min(available,maxRootWidth);
        LinearLayout.LayoutParams params=(LinearLayout.LayoutParams)root.getLayoutParams();
        if(params.width!=target){params.width=target;root.setLayoutParams(params);}
      });
      LinearLayout header=new LinearLayout(this);header.setOrientation(wide?LinearLayout.HORIZONTAL:LinearLayout.VERTICAL);
      header.setGravity(Gravity.CENTER_VERTICAL);root.addView(header,new LinearLayout.LayoutParams(-1,-2));
      LinearLayout brand=new LinearLayout(this);brand.setOrientation(LinearLayout.HORIZONTAL);brand.setGravity(Gravity.CENTER_VERTICAL);
      header.addView(brand,new LinearLayout.LayoutParams(wide?0:-1,-2,wide?1f:0f));
      ImageView logo=new ImageView(this);
      logo.setContentDescription("Hasani Books");
      logo.setImageResource(getResources().getIdentifier("hasani_books_logo","drawable",getPackageName()));
      logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
      logo.setPadding(dp(4),dp(3),dp(4),dp(3));logo.setBackground(bg(Color.WHITE,5));
      brand.addView(logo,new LinearLayout.LayoutParams(dp(wide?Math.max(66,Math.min(112,cfg.screenWidthDp/10)):76),dp(wide?42:46)));
      LinearLayout heading=new LinearLayout(this);heading.setOrientation(LinearLayout.VERTICAL);heading.setPadding(dp(12),0,dp(6),0);
      TextView brandName=text("HASANI",wide?Math.max(18,Math.min(28,cfg.screenWidthDp/39)):23,INK,true);
      brandName.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));brandName.setLetterSpacing(.12f);
      heading.addView(brandName);
      TextView subtitle=text("SMART ATTENDANCE",wide?11:10,INK,true);subtitle.setLetterSpacing(.09f);heading.addView(subtitle);
      TextView edition=text("EXECUTIVE DIAMOND  •  "+DESIGN_EDITION,wide?12:10,DIAMOND_ACCENT,true);
      edition.setLetterSpacing(.04f);heading.addView(edition);
      brand.addView(heading,new LinearLayout.LayoutParams(0,-2,1));
      LinearLayout headerActions=new LinearLayout(this);headerActions.setOrientation(LinearLayout.HORIZONTAL);headerActions.setGravity(Gravity.CENTER_VERTICAL|Gravity.END);
      LinearLayout.LayoutParams headerParams=new LinearLayout.LayoutParams(wide?-2:-1,-2);headerParams.topMargin=dp(wide?0:8);header.addView(headerActions,headerParams);
      terminalConnection=text("Checking payroll…",wide?12:11,GOLD,true);terminalConnection.setGravity(Gravity.CENTER);terminalConnection.setPadding(dp(6),dp(6),dp(6),dp(6));
      terminalConnection.setMaxWidth(dp(wide?154:170));
      headerActions.addView(terminalConnection,new LinearLayout.LayoutParams(wide?-2:0,-2,wide?0f:1f));
      LinearLayout clock=new LinearLayout(this);royalClock=clock;clock.setOrientation(LinearLayout.VERTICAL);clock.setGravity(Gravity.CENTER);
      clock.setPadding(dp(wide?18:10),dp(8),dp(wide?18:10),dp(8));
      clock.setBackground(raised(0xff313b45,0xff111820,0xffba985f,24));
      time=text("",wide?116:54,INK,true);time.setGravity(Gravity.CENTER);time.setSingleLine(true);
      time.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));time.setFontFeatureSettings("tnum");
      time.setAutoSizeTextTypeUniformWithConfiguration(22,wide?116:54,1,android.util.TypedValue.COMPLEX_UNIT_SP);
      clock.addView(time,new LinearLayout.LayoutParams(-1,dp(wide?Math.max(82,heroHeight*.39f):77)));
      date=text("",wide?Math.max(13,Math.min(22,cfg.screenWidthDp/47)):14,INK,false);date.setGravity(Gravity.CENTER);clock.addView(date,0);
      clockPeriod=text("",wide?16:12,DIAMOND_ACCENT,true);clockPeriod.setGravity(Gravity.CENTER);gap(clock,clockPeriod,0);
      dualThumbGuide=DualThumbGuide.create(this,false);gap(clock,dualThumbGuide,0);
      time.setOnLongClickListener(v->{if(!busy){clearMatch();handler.removeCallbacks(returnToClock);managementOpen=true;actionSelected=false;feedback.setText("");showTab();loadPayroll();}return true;});
      LinearLayout body=new LinearLayout(this);body.setOrientation(wide?LinearLayout.HORIZONTAL:LinearLayout.VERTICAL);
      gap(root,body,wide?12:12);
      LinearLayout left=new LinearLayout(this);left.setOrientation(LinearLayout.VERTICAL);
      LinearLayout right=new LinearLayout(this);right.setOrientation(LinearLayout.VERTICAL);
      LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(wide?0:-1,-2,wide?0.55f:0);
      if(wide)lp.rightMargin=dp(10);body.addView(left,lp);
      if(wide){
        heroDivider=new View(this);heroDivider.setBackgroundColor(0x88e6c88b);
        LinearLayout.LayoutParams dividerParams=new LinearLayout.LayoutParams(dp(1),dp(heroHeight));dividerParams.gravity=Gravity.CENTER_VERTICAL;
        body.addView(heroDivider,dividerParams);
      }
      LinearLayout.LayoutParams rp=new LinearLayout.LayoutParams(wide?0:-1,-2,wide?0.45f:0);if(wide)rp.leftMargin=dp(10);body.addView(right,rp);
      if(wide)clock.setMinimumHeight(dp(heroHeight));
      left.addView(clock,new LinearLayout.LayoutParams(-1,-2));
      profilePanel=panel();gap(left,profilePanel,0);
      profilePanel.addView(text("EMPLOYEE ATTENDANCE",13,GOLD,true));
      profileSummary=text("Personal pilot  •  "+EMPLOYEE,17,INK,true);gap(profilePanel,profileSummary,8);
      state=text("",15,TEAL,true);gap(profilePanel,state,5);
      modeStatus=text("",12,GOLD,true);gap(profilePanel,modeStatus,5);
      managementPanel=new LinearLayout(this);managementPanel.setOrientation(LinearLayout.VERTICAL);
      gap(managementPanel,text(installedVersion()+"  •  HED2073 PILOT",12,GOLD,true),8);
      gap(managementPanel,text("Register the device through Administrator setup. No employee login required.",14,MUTED,false),8);
      gap(managementPanel,text("Kiosk display stays awake while the terminal is open. Reopen the app after a device restart to recover pending attendance.",12,MUTED,false),6);
      Button adminSetup=button("ADMIN LOGIN • Employee setup",Color.rgb(44,67,91),INK);gap(managementPanel,adminSetup,12);
      adminSetup.setOnClickListener(v->startActivity(new Intent(this,AdminActivity.class)));
      Button hq=button("HQ ATTENDANCE CONTROL CENTRE",Color.rgb(44,67,91),INK);gap(managementPanel,hq,8);
      hq.setOnClickListener(v->{try{startActivity(new Intent(Intent.ACTION_VIEW,android.net.Uri.parse("https://hasaniworkhub.onrender.com/attendance-hq")));}catch(Exception e){android.widget.Toast.makeText(this,"Open the HQ page in your browser.",android.widget.Toast.LENGTH_LONG).show();}});

      tabs=panel();gap(right,tabs,0);
      tabs.setBackground(raised(0xff292f36,0xff10151c,0xff9a8057,24));tabs.setElevation(dp(2));tabs.setGravity(Gravity.CENTER);
      tabs.setPadding(dp(8),dp(6),dp(8),dp(6));if(wide)tabs.setMinimumHeight(dp(heroHeight));
      mainTab=button("MAIN",GOLD,BG);breakTab=button("BREAK",GOLD,BG);
      final int circle=wide?Math.max(144,Math.min(heroHeight-80,Math.min(330,(int)(Math.min(cfg.screenWidthDp,1280)*.39f)-46))):Math.max(160,Math.min(226,cfg.screenWidthDp-90));
      scanButton=button("SCAN\nFINGERPRINT",GOLD,BG);scanButton.setTextSize(Math.max(12,Math.min(20,circle/14)));
      scanButton.setMinHeight(dp(circle));scanButton.setMinimumHeight(dp(circle));
      scanButton.setBackground(SapphireTerminalArt.sensor(density));scanButton.setTextColor(INK);
      scanButton.setElevation(dp(10));scanButton.setGravity(Gravity.CENTER);scanButton.setPadding(dp(12),dp(10),dp(12),dp(10));scanButton.setSingleLine(false);scanButton.setMaxLines(2);
      android.graphics.drawable.Drawable finger=getDrawable(getResources().getIdentifier("fingerprint","drawable",getPackageName()));
      if(finger!=null){int icon=dp(Math.min(116,circle/2-10));finger.setBounds(0,0,icon,icon);finger.setTint(Color.WHITE);scanButton.setCompoundDrawables(null,finger,null,null);scanButton.setCompoundDrawablePadding(dp(5));}
      captureState=text("SECURE CAPTURE",wide?15:14,GOLD,true);captureState.setGravity(Gravity.CENTER);
      captureState.setPadding(dp(4),dp(2),dp(4),dp(2));
      LinearLayout intentRow=new LinearLayout(this);intentRow.setOrientation(LinearLayout.HORIZONTAL);
      intentMain=button("MAIN",PANEL,INK);intentBreak=button("BREAK",PANEL,INK);
      int intentHeight=dp(wide?Math.max(84,Math.min(132,heroHeight/3)):94);
      LinearLayout.LayoutParams mainParams=new LinearLayout.LayoutParams(0,intentHeight,1);mainParams.rightMargin=dp(7);
      intentRow.addView(intentMain,mainParams);
      intentRow.addView(intentBreak,new LinearLayout.LayoutParams(0,intentHeight,1));
      intentMain.setTextSize(wide?18:15);intentBreak.setTextSize(wide?18:15);
      intentMain.setSingleLine(false);intentBreak.setSingleLine(false);intentMain.setMaxLines(2);intentBreak.setMaxLines(2);
      intentMain.setPadding(dp(4),dp(3),dp(4),dp(3));intentBreak.setPadding(dp(4),dp(3),dp(4),dp(3));
      gap(clock,intentRow,wide?18:10);
      intentMain.setOnClickListener(v->selectIntent("MAIN"));intentBreak.setOnClickListener(v->selectIntent("BREAK"));
      tabs.addView(scanButton,new LinearLayout.LayoutParams(dp(circle),dp(circle)));scanButton.setOnClickListener(v->startSmartScan());
      gap(tabs,captureState,8);
      queueStatus=text("",14,GOLD,true);queueStatus.setGravity(Gravity.CENTER);gap(tabs,queueStatus,8);
      captureProgress=new android.widget.ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);captureProgress.setMax(30);
      captureProgress.setProgressTintList(android.content.res.ColorStateList.valueOf(GOLD));
      captureProgress.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(0xff254060));
      tabs.addView(captureProgress,new LinearLayout.LayoutParams(wide?dp(Math.min(circle,240)):-1,dp(8)));captureProgress.setVisibility(View.GONE);
      lastCaptureStatus=text("",wide?12:13,MUTED,false);lastCaptureStatus.setGravity(Gravity.CENTER);gap(tabs,lastCaptureStatus,6);lastCaptureStatus.setVisibility(View.GONE);
      onlineFallback=button("USE ONLINE SAVE (SLOWER)",0xff293f57,GOLD);gap(tabs,onlineFallback,6);
      onlineFallback.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Online payroll save")
        .setMessage("Instant capture is not ready. This explicitly uses the slower live payroll connection and waits for confirmation.")
        .setNegativeButton("Wait for instant capture",null).setPositiveButton("Use online save",(d,w)->startOnlineScan()).show());
      Button methods=button("PIN • NFC • QR",PANEL,INK);methods.setOnClickListener(v->{if(!busy&&!choosingAction)startActivity(new Intent(this,PayrollMethodsActivity.class));});
      Button testMethods=button("METHOD TEST / LOCAL PC",0xff293f57,GOLD);gap(managementPanel,testMethods,8);testMethods.setOnClickListener(v->{if(!busy)startActivity(new Intent(this,MethodsActivity.class));});
      mainTab.setOnClickListener(v->selectAction(false));breakTab.setOnClickListener(v->selectAction(true));
      terminalPanel=panel();gap(right,terminalPanel,12);
      terminalPanel.addView(text("Record attendance",18,GOLD,true));
      String[] titles={"MAIN IN","MAIN OUT","Morning break","Afternoon break","Evening break"};
      for(int group=0;group<5;group++){
        LinearLayout tile=panel();tile.setPadding(dp(12),dp(8),dp(12),dp(8));gap(terminalPanel,tile,8);
        TextView tileTitle=text(titles[group],14,INK,true);
        if(wide){tile.setOrientation(LinearLayout.HORIZONTAL);tile.setGravity(Gravity.CENTER_VERTICAL);tile.addView(tileTitle,new LinearLayout.LayoutParams(dp(120),-2));}
        else tile.addView(tileTitle);
        final int first=group<2?group:2+(group-2)*2;int count=group<2?1:2;
        LinearLayout actions=new LinearLayout(this);
        for(int j=0;j<count;j++){
          final int k=first+j;
          LinearLayout cell=new LinearLayout(this);cell.setOrientation(LinearLayout.VERTICAL);
          LinearLayout.LayoutParams cp=new LinearLayout.LayoutParams(0,-2,1);if(j>0)cp.leftMargin=dp(8);actions.addView(cell,cp);
          terminalTimes[k]=text("—",12,MUTED,false);gap(cell,terminalTimes[k],2);
          terminalActions[k]=button(group<2?titles[group]:j==0?"Start break":"End break",GOLD,BG);
          gap(cell,terminalActions[k],3);terminalActions[k].setOnClickListener(v->startSmartScan(PunchRules.ACTIONS[k]));
        }
        if(wide)tile.addView(actions,new LinearLayout.LayoutParams(0,-2,1));else gap(tile,actions,4);
      }
      insightPanel=panel();gap(left,insightPanel,12);
      insightPanel.addView(text("Shift & break allowance",16,GOLD,true));
      shiftInfo=text("Checking assigned shift…",15,INK,true);gap(insightPanel,shiftInfo,8);
      breakInfo=text("",14,TEAL,true);gap(insightPanel,breakInfo,8);
      warningsInfo=text("",13,GOLD,false);gap(insightPanel,warningsInfo,6);
      timelinePanel=panel();gap(root,timelinePanel,12);timelinePanel.addView(text("Today’s timeline",16,GOLD,true));
      timelineText=text("Awaiting payroll status.",14,MUTED,false);gap(timelinePanel,timelineText,8);
      homeButton=button("‹  Back to clock",Color.rgb(44,67,91),INK);gap(root,homeButton,12);
      homeButton.setOnClickListener(v->showHome());
      managementButton=button("Administrator",PANEL,INK);managementButton.setTextSize(wide?12:11);
      managementButton.setPadding(dp(8),dp(3),dp(8),dp(3));
      managementButton.setBackground(raised(0xff0a2144,0xff08172d,0xff34557e,8));
      headerActions.addView(managementButton,new LinearLayout.LayoutParams(-2,dp(48)));
      managementButton.setOnClickListener(v->{if(!busy&&!choosingAction){clearMatch();handler.removeCallbacks(returnToClock);managementOpen=true;actionSelected=false;feedback.setText("");showTab();loadPayroll();}});
      feedback=text("",wide?17:16,TEAL,true);if(wide)feedback.setGravity(Gravity.CENTER);gap(right,feedback,10);
      matchCard=panel();gap(wide?right:left,matchCard,wide?0:12);matchCard.setVisibility(View.GONE);
      balanceCard=new LinearLayout(this);balanceCard.setOrientation(LinearLayout.VERTICAL);
      balanceCard.setPadding(dp(12),dp(8),dp(12),dp(8));
      balanceCard.setBackground(raised(0xff103d48,0xff092737,0xff3b9c9c,16));gap(matchCard,balanceCard,0);
      matchBalanceTitle=text("DAILY BREAK BALANCE",wide?14:12,INK,true);matchBalanceTitle.setGravity(Gravity.CENTER);balanceCard.addView(matchBalanceTitle);
      matchBreakBalance=text("",wide?Math.max(26,Math.min(44,cfg.screenWidthDp/29)):32,TEAL,true);
      matchBreakBalance.setGravity(Gravity.CENTER);matchBreakBalance.setFontFeatureSettings("tnum");gap(balanceCard,matchBreakBalance,0);
      matchBalanceDetails=text("",wide?13:11,INK,false);matchBalanceDetails.setGravity(Gravity.CENTER);gap(balanceCard,matchBalanceDetails,0);
      balanceProgress=new android.widget.ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
      balanceProgress.setMax(100);balanceProgress.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(0xff254b5a));
      LinearLayout.LayoutParams meter=new LinearLayout.LayoutParams(-1,dp(6));meter.topMargin=dp(4);balanceCard.addView(balanceProgress,meter);
      matchBalanceSource=text("",11,MUTED,false);matchBalanceSource.setGravity(Gravity.CENTER);gap(balanceCard,matchBalanceSource,2);
      balanceCard.setVisibility(View.GONE);
      LinearLayout identity=matchCard;
      if(wide){
        matchIdentity=new LinearLayout(this);matchIdentity.setOrientation(LinearLayout.VERTICAL);matchIdentity.setGravity(Gravity.CENTER);matchIdentity.setMinimumHeight(dp(heroHeight));gap(left,matchIdentity,0);matchIdentity.setVisibility(View.GONE);identity=matchIdentity;
        matchCard.setBackgroundColor(Color.TRANSPARENT);matchCard.setGravity(Gravity.CENTER);matchCard.setElevation(0);matchCard.setPadding(dp(12),dp(10),dp(12),dp(10));matchCard.setMinimumHeight(dp(heroHeight));
      }
      TextView matched=matchHeadline=text("ATTENDANCE RECORDED",wide?Math.max(15,Math.min(30,cfg.screenWidthDp/39)):19,INK,true);matched.setGravity(Gravity.CENTER);
      matchPhoto=new ImageView(this);matchPhoto.setContentDescription("Payroll employee photo");matchPhoto.setScaleType(ImageView.ScaleType.CENTER_CROP);
      int photoSize=wide?Math.min(248,(int)(heroHeight*.57f)):112;
      LinearLayout.LayoutParams photoParams=new LinearLayout.LayoutParams(dp(photoSize),dp(wide?photoSize:112));photoParams.gravity=Gravity.CENTER;photoParams.topMargin=dp(wide?0:14);
      {
        matchPhotoFrame=new android.widget.FrameLayout(this);matchPhotoFrame.setBackground(raised(0xff293d55,0xff152437,0xffd4b27b,16));matchPhotoFrame.setPadding(dp(3),dp(3),dp(3),dp(3));
        matchPhoto.setBackground(bg(0xff0b2246,14));matchPhoto.setClipToOutline(true);matchPhotoFrame.addView(matchPhoto,new android.widget.FrameLayout.LayoutParams(-1,-1));identity.addView(matchPhotoFrame,photoParams);
      }
      photoNotice=text("Payroll photo unavailable",13,MUTED,false);photoNotice.setGravity(Gravity.CENTER);gap(identity,photoNotice,8);
      matchName=text("",wide?Math.max(19,Math.min(34,cfg.screenWidthDp/35)):23,INK,true);matchName.setGravity(Gravity.CENTER);gap(identity,matchName,wide?12:10);
      matchId=text("",wide?Math.max(14,Math.min(22,cfg.screenWidthDp/55)):15,GOLD,true);matchId.setGravity(Gravity.CENTER);gap(identity,matchId,3);
      int checkSize=wide?Math.max(48,Math.min(105,(int)(heroHeight*.23f))):58;
      TextView check=matchSymbol=text("✓",Math.max(27,checkSize/2),INK,true);check.setGravity(Gravity.CENTER);check.setBackground(SapphireTerminalArt.success(density));
      LinearLayout.LayoutParams checkParams=new LinearLayout.LayoutParams(dp(checkSize),dp(checkSize));checkParams.gravity=Gravity.CENTER;checkParams.topMargin=dp(wide?0:10);
      matchCard.addView(check,checkParams);
      gap(matchCard,matched,6);
      TextView saved=matchSaveStatus=text("Punch recorded",wide?Math.max(14,Math.min(22,cfg.screenWidthDp/55)):15,TEAL,true);saved.setGravity(Gravity.CENTER);saved.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);gap(matchCard,saved,2);
      goldDivider(matchCard,Math.min(160,cfg.screenWidthDp/5),wide?8:7,true);
      matchAction=text("",wide?Math.max(19,Math.min(38,cfg.screenWidthDp/37)):19,BG,true);matchAction.setGravity(Gravity.CENTER);matchAction.setBackground(raised(0xff6af5ff,0xff26dbe9,0xffb3fcff,10));matchAction.setPadding(dp(12),dp(8),dp(12),dp(8));gap(matchCard,matchAction,wide?8:6);
      matchDetails=text("",wide?Math.max(22,Math.min(47,cfg.screenWidthDp/29)):18,INK,true);matchDetails.setGravity(Gravity.CENTER);gap(matchCard,matchDetails,3);
      matchNet=text("",wide?17:14,INK,true);matchNet.setGravity(Gravity.CENTER);matchNet.setPadding(dp(8),dp(6),dp(8),dp(6));matchNet.setBackground(raised(0xff203652,0xff0a203a,0xff506f89,12));gap(matchCard,matchNet,4);matchNet.setVisibility(View.GONE);
      returnHint=text("Returning to clock…",13,MUTED,false);returnHint.setGravity(Gravity.CENTER);gap(matchCard,returnHint,8);returnHint.setVisibility(View.GONE);
      mainPanel=panel();gap(root,mainPanel,12);
      mainPanel.addView(text("MAIN  •  "+EMPLOYEE,19,INK,true));
      mainStatus=text("",14,MUTED,false);gap(mainPanel,mainStatus,8);
      in=button("IN",TEAL,BG);gap(mainPanel,in,12);
      out=button("OUT",Color.rgb(139,59,66),INK);gap(mainPanel,out,12);
      in.setOnClickListener(v->authenticate("MAIN IN"));out.setOnClickListener(v->authenticate("MAIN OUT"));
      breakPanel=panel();gap(root,breakPanel,12);
      breakPanel.addView(text("BREAK  •  "+EMPLOYEE,19,INK,true));
      gap(breakPanel,text("IN starts a break. OUT ends it. Breaks require active MAIN attendance.",13,MUTED,false),6);
      String[] periods={"MORNING","AFTERNOON","EVENING"};
      for(int i=0;i<3;i++){
        gap(breakPanel,text(periods[i],15,INK,true),16);
        breakTimes[i]=text("",13,MUTED,false);gap(breakPanel,breakTimes[i],4);
        LinearLayout row=new LinearLayout(this);gap(breakPanel,row,8);
        final String ai=periods[i]+" IN", ao=periods[i]+" OUT";
        breakButtons[i*2]=button("IN",TEAL,BG);breakButtons[i*2+1]=button("OUT",Color.rgb(139,59,66),INK);
        pair(row,breakButtons[i*2],breakButtons[i*2+1]);
        breakButtons[i*2].setOnClickListener(v->authenticate(ai));breakButtons[i*2+1].setOnClickListener(v->authenticate(ao));
      }
      gap(root,managementPanel,10);
      LinearLayout live=panel();gap(managementPanel,live,14);
      live.addView(text("Live Payroll Attendance Card",19,INK,true));
      gap(live,text("HED2073 • Live payroll attendance. Administrator registration required.",12,GOLD,false),6);
      payrollStatus=text("Device not registered. Use Administrator setup.",14,MUTED,false);gap(live,payrollStatus,9);
      payrollLogin=button("Register through administrator",TEAL,BG);gap(live,payrollLogin,12);
      payrollLogin.setOnClickListener(v->startActivity(new Intent(this,AdminActivity.class)));
      copyKey=button("Copy pilot device public key",Color.rgb(44,67,91),INK);gap(live,copyKey,8);
      copyKey.setVisibility(View.GONE);copyKey.setOnClickListener(v->{try{
        ((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(android.content.ClipData.newPlainText("Pilot public key",publicKey()));
        feedback.setText("Public key copied. Give it to the payroll administrator for Render setup.");
        new AlertDialog.Builder(this).setMessage("Public key copied. Set it as ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY on Render.").setPositiveButton("OK",null).show();
      }catch(Exception e){feedback.setText("Link your personal device first.");}});
      liveToggle=button("Enable live pilot",TEAL,BG);gap(live,liveToggle,8);
      liveToggle.setVisibility(View.GONE);liveToggle.setOnClickListener(v->{restoreDevice();});
      LinearLayout controls=new LinearLayout(this);gap(live,controls,8);
      payrollRefresh=button("Refresh live card",Color.rgb(44,67,91),INK);payrollLogout=button("Sign out",Color.rgb(44,67,91),INK);pair(controls,payrollRefresh,payrollLogout);
      payrollRefresh.setOnClickListener(v->loadPayroll());payrollLogout.setVisibility(View.GONE);
      queueRecoveryInfo=text("",13,MUTED,false);gap(live,queueRecoveryInfo,8);
      queueRetry=button("Retry pending attendance",PANEL,INK);gap(live,queueRetry,4);
      queueRetry.setOnClickListener(v->syncPendingPunch());

      payrollPeriod=text("",16,INK,true);payrollPeriod.setGravity(Gravity.CENTER);gap(live,payrollPeriod,14);
      LinearLayout months=new LinearLayout(this);gap(live,months,6);months.setVisibility(View.GONE);
      payrollPrev=button("Previous month",Color.rgb(44,67,91),INK);payrollNext=button("Next month",Color.rgb(44,67,91),INK);pair(months,payrollPrev,payrollNext);
      payrollPrev.setOnClickListener(v->{payrollMonth=payrollMonth.minusMonths(1);loadPayroll();});
      payrollNext.setOnClickListener(v->{payrollMonth=payrollMonth.plusMonths(1);loadPayroll();});
      payrollRows=new LinearLayout(this);payrollRows.setOrientation(LinearLayout.VERTICAL);gap(live,payrollRows,10);
      updatePayrollControls();
      LinearLayout capability=panel();gap(managementPanel,capability,14);capability.setVisibility(View.GONE);
      capability.addView(text("Device verification",19,INK,true));
      device=text("",13,MUTED,false);gap(capability,device,8);
      bioTest=button("Test biometric sensor",TEAL,BG);gap(capability,bioTest,12);
      bioTest.setOnClickListener(v->authenticate("TEST"));
      enroll=button("Open biometric settings",PANEL,INK);gap(capability,enroll,8);
      enroll.setOnClickListener(v->openSettings());

      LinearLayout setup=panel();gap(managementPanel,setup,14);setup.setVisibility(View.GONE);
      setup.addView(text("Employee setup",19,INK,true));
      gap(setup,text("Employee ID: "+EMPLOYEE,20,TEAL,true),8);
      linkStatus=text("",14,MUTED,false);gap(setup,linkStatus,8);
      gap(setup,text("Use only your own enrolled biometrics on this personal phone. Android does not identify the individual finger. This is a test device link, not fingerprint enrollment.",13,MUTED,false),8);
      link=button("Link my device biometric",TEAL,BG);gap(setup,link,12);
      link.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Set up "+EMPLOYEE).setMessage("Confirm this is your personal device and only your own biometrics are enrolled. This link will not identify employees on a shared terminal or update payroll.").setNegativeButton("Cancel",null).setPositiveButton("Confirm & verify",(d,w)->authenticate("LINK")).show());
      unlink=button("Unlink test device",Color.rgb(44,67,91),INK);gap(setup,unlink,8);
      unlink.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Unlink pilot device?").setMessage("This removes the local verification link only. Existing test history is retained.").setNegativeButton("Cancel",null).setPositiveButton("Unlink",(d,w)->{deleteKey();prefs.edit().remove("linked").apply();feedback.setText("Local device link removed.");refresh();}).show());
      LinearLayout log=panel();gap(managementPanel,log,14);log.setVisibility(View.GONE);log.addView(text("Local test history",19,INK,true));
      history=text("",14,MUTED,false);gap(log,history,10);
      reset=button("Clear demo history",Color.rgb(44,67,91),INK);gap(log,reset,14);
      reset.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Clear local test history?").setMessage("This affects only this test app.").setNegativeButton("Cancel",null).setPositiveButton("Clear",(d,w)->{clearTestHistory();feedback.setText("Local pilot history cleared.");refresh();}).show());
      gap(managementPanel,text("No fingerprint images stored · Live punches require verified device signatures",12,MUTED,false),18);
      kioskFooter=new LinearLayout(this);kioskFooter.setOrientation(LinearLayout.VERTICAL);gap(root,kioskFooter,wide?10:8);
      View footerRule=new View(this);footerRule.setBackgroundColor(0x88e6c88b);kioskFooter.addView(footerRule,new LinearLayout.LayoutParams(-1,dp(1)));
      LinearLayout footerRow=new LinearLayout(this);footerRow.setGravity(Gravity.CENTER_VERTICAL);gap(kioskFooter,footerRow,4);
      TextView footerText=text("Secure capture • Auto sync",wide?12:11,MUTED,false);footerRow.addView(footerText,new LinearLayout.LayoutParams(0,-2,1));
      footerRow.addView(text("MYT  |  DESIGN "+DESIGN_EDITION,wide?12:11,DIAMOND_ACCENT,true));
      methods.setText("Other attendance methods");methods.setTextSize(11);methods.setMinHeight(dp(48));methods.setMinimumHeight(dp(48));
      methods.setBackground(raised(0xff27323d,0xff141c24,0xff655942,8));methods.setTextColor(INK);
      LinearLayout.LayoutParams methodsParams=new LinearLayout.LayoutParams(-2,dp(48));methodsParams.gravity=Gravity.CENTER_HORIZONTAL;methodsParams.topMargin=dp(4);kioskFooter.addView(methods,methodsParams);
      setContentView(scroll);speech=new android.speech.tts.TextToSpeech(this,status->{speechReady=status==android.speech.tts.TextToSpeech.SUCCESS;});updateClock();refresh();restoreDevice();handler.post(queueTicker);
    }
    private void updatePayrollControls(){
      boolean signed=payrollSession!=null;
      payrollLogin.setVisibility(signed?View.GONE:View.VISIBLE);
      payrollPeriod.setText("Today’s attendance");
      enable(payrollLogin,!payrollBusy);enable(payrollRefresh,signed&&!payrollBusy);enable(payrollLogout,!busy&&!queuePending&&(signed||payrollBusy));
      enable(payrollRefresh,signed&&!payrollBusy&&!busy);
      enable(payrollPrev,signed&&!payrollBusy&&!liveMode&&!busy&&payrollMonth.getYear()>2000);
      enable(payrollNext,signed&&!payrollBusy&&!liveMode&&!busy&&payrollMonth.isBefore(YearMonth.now(PunchRules.ZONE)));
      if(queueRecoveryInfo!=null)queueRecoveryInfo.setText(queuePending?
        (queueSyncBusy?"Pending attendance • Synchronizing":queueMessage.isEmpty()?"Pending attendance retained on device":queueMessage):
        "No unresolved local attendance");
      if(queueRetry!=null){queueRetry.setVisibility(queuePending?View.VISIBLE:View.GONE);enable(queueRetry,signed&&queuePending&&!queueSyncBusy&&!busy&&queueEncryptionReady);}

    }
    private void restoreDevice(){
      String token=prefs.getString("device_token_v19","");
      if(token.isEmpty()||prefs.getLong("device_expires_v19",0)<=System.currentTimeMillis()||!linked()){
        clearProfileCache();payrollSession=null;liveRow=null;liveCanCreate=false;confirmedStatus=false;smartChoices=null;acceptInsights(null);payrollStatus.setText("Registration required. Open Administrator setup.");refresh();return;
      }
      if(payrollSession==null||!token.equals(payrollSession.token)){
        clearProfileCache();payrollSession=new PayrollApi.Session(token,EMPLOYEE);
        confirmedStatus=false;nextStatusAttemptAt=0;liveMode=true;
      }
      refresh();maybeRefreshPayrollStatus();
    }
    // Read-only status check independently of MAIN/BREAK selection.
    // Keep calls bounded and never compete with an active biometric, local queue, or grant request.
    private void maybeRefreshPayrollStatus(){
      if(!foreground||!liveMode||payrollSession==null||payrollBusy||busy||queuePending||queueSyncBusy||warmingChallenge||matchVisible)return;
      if(prefs.getLong("device_expires_v19",0)<=System.currentTimeMillis())return;
      final long at=android.os.SystemClock.elapsedRealtime();
      if(at<nextStatusAttemptAt)return;
      if(freshStatus()&&at-statusReceived<STATUS_REFRESH_MS)return;
      loadPayroll();
    }
    private void loadPayroll(){
      if(payrollSession==null||payrollBusy||busy)return;
      nextStatusAttemptAt=android.os.SystemClock.elapsedRealtime()+STATUS_RETRY_MS;
      if(liveMode)payrollMonth=YearMonth.now(PunchRules.ZONE);
      PayrollApi.Session session=payrollSession;YearMonth period=payrollMonth;long epoch=++payrollEpoch;final boolean readingLive=liveMode;
      payrollBusy=true;if(liveMode){liveRow=null;liveCanCreate=false;serverActions=null;testWindow=false;confirmedStatus=false;smartChoices=null;}payrollRows.removeAllViews();payrollStatus.setText("Loading "+period+" from payroll…");updatePayrollControls();refresh();
      statusWorker.execute(()->{try{
         JSONObject pilot=readingLive?verifiedPilotStatus(session):null;
         if(pilot!=null)reportPilotTelemetry(session);
         JSONArray rows=new JSONArray();if(pilot!=null&&pilot.optJSONObject("row")!=null){JSONObject row=pilot.optJSONObject("row");row.put("employee_id",EMPLOYEE);rows.put(row);}
         runOnUiThread(()->{if(isDestroyed()||epoch!=payrollEpoch)return;payrollBusy=false;payrollStatus.setText("Connected • "+session.name+(liveMode?" • LIVE PILOT • ":" • VIEW ONLY • ")+now().format(DateTimeFormatter.ofPattern("HH:mm:ss",Locale.ENGLISH))+" MYT");renderPayrollRows(rows);if(liveMode)captureLiveRow(rows,pilot);android.util.Log.i("HasaniPayrollStatus","status_check="+(freshStatus()?"VERIFIED":"UNVERIFIED"));updatePayrollControls();refresh();});
      }catch(Exception ex){runOnUiThread(()->payrollFailure(epoch,ex));}});
    }
    private void payrollFailure(long epoch,Exception ex){
      if(isDestroyed()||epoch!=payrollEpoch)return;
      payrollBusy=false;liveRow=null;liveCanCreate=false;confirmedStatus=false;smartChoices=null;acceptInsights(null);payrollRows.removeAllViews();
      android.util.Log.i("HasaniPayrollStatus","status_check="+(ex instanceof PayrollApi.Failure?"HTTP_"+((PayrollApi.Failure)ex).code:ex instanceof SecurityException?"IDENTITY_CHECK_FAILED":"NETWORK_ERROR"));
      if(ex instanceof PayrollApi.Failure){PayrollApi.Failure f=(PayrollApi.Failure)ex;if(f.code==401||f.code==403){clearProfileCache();payrollSession=null;prefs.edit().remove("device_token_v19").remove("device_expires_v19").apply();}payrollStatus.setText(f.getMessage());}
      else payrollStatus.setText(liveMode?pilotError(ex):"Connection failed. Check internet and try again.");
      updatePayrollControls();refresh();
    }
    private void signOutPayroll(){selectedIntent="";clearProfileCache();invalidatePreparedChallenge();acceptInsights(null);liveMode=false;liveRow=null;liveCanCreate=false;payrollEpoch++;payrollSession=null;payrollBusy=false;payrollRows.removeAllViews();payrollStatus.setText("Signed out of payroll.");updatePayrollControls();refresh();}
    private String minuteTime(String time){return time!=null&&time.matches("[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]+)?")?time.substring(0,5):time;}
    private String val(JSONObject row,String key){String v=row.optString(key,"");return row.isNull(key)||v.trim().isEmpty()||"-".equals(v.trim())||"null".equalsIgnoreCase(v)?"—":minuteTime(v);}
    private void renderPayrollRows(JSONArray rows){
      payrollRows.removeAllViews();
      if(rows.length()==0){payrollRows.addView(text("No attendance record returned for today.",14,MUTED,false));return;}
      for(int i=rows.length()-1;i>=0;i--){JSONObject r=rows.optJSONObject(i);
        LinearLayout day=new LinearLayout(this);day.setOrientation(LinearLayout.VERTICAL);day.setPadding(dp(12),dp(10),dp(12),dp(10));day.setBackground(bg(BG,12));
        day.addView(text(val(r,"attendance_date").substring(0,10)+"   "+val(r,"status"),14,INK,true));
        gap(day,text("MAIN       IN "+val(r,"check_in")+"   OUT "+val(r,"check_out"),13,TEAL,false),8);
        gap(day,text("MORNING     IN "+val(r,"morning_in")+"   OUT "+val(r,"morning_out"),12,MUTED,false),5);
        gap(day,text("AFTERNOON   IN "+val(r,"afternoon_in")+"   OUT "+val(r,"afternoon_out"),12,MUTED,false),5);
        gap(day,text("EVENING     IN "+val(r,"overtime_in")+"   OUT "+val(r,"overtime_out"),12,MUTED,false),5);
        gap(payrollRows,day,8);
      }
    }
    private int dp(float n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
    private TextView text(String s,int size,int color,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);t.setLineSpacing(dp(2),1.0f);return t;}
    private GradientDrawable bg(int c,int r){GradientDrawable g=new GradientDrawable();g.setColor(c);g.setCornerRadius(dp(r));return g;}
    private GradientDrawable raised(int top,int bottom,int stroke,int radius){
      GradientDrawable g=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{top,bottom});
      g.setCornerRadius(dp(radius));g.setStroke(dp(1),stroke);return g;
    }
    private LinearLayout panel(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setPadding(dp(14),dp(12),dp(14),dp(12));l.setBackground(raised(0xff24384c,0xff152437,0xff34475c,14));l.setElevation(dp(3));return l;}
    private Button button(String label,int c,int fg){Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setTextSize(13);b.setTextColor(c==GOLD||c==TEAL?BG:INK);b.setTypeface(Typeface.DEFAULT,Typeface.BOLD);b.setMinHeight(dp(48));b.setMinimumHeight(dp(48));b.setPadding(dp(8),dp(10),dp(8),dp(10));b.setBackground(c==GOLD?raised(0xff6af5ff,0xff26dbe9,0xffa6faff,10):c==TEAL?raised(0xff78f1be,0xff39e992,0xffa2f9d8,10):Color.red(c)>Color.blue(c)?raised(0xffa03e4b,0xff642936,0xffc77a86,10):raised(0xff15365e,0xff0a2040,0xff5482ad,10));b.setElevation(dp(2));return b;}
    private void goldDivider(LinearLayout l,int width,int margin,boolean center){View line=new View(this);line.setBackground(new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,new int[]{0xff34475c,0xffe4c99b,0xff34475c}));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(dp(width),dp(2));p.topMargin=dp(margin);p.gravity=center?Gravity.CENTER_HORIZONTAL:Gravity.START;l.addView(line,p);}
    private void gap(LinearLayout l,View v,int top){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(top);l.addView(v,p);}
    private void pair(LinearLayout l,Button a,Button b){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,-2,1);p.rightMargin=dp(4);l.addView(a,p);LinearLayout.LayoutParams q=new LinearLayout.LayoutParams(0,-2,1);q.leftMargin=dp(4);l.addView(b,q);}
    private ZonedDateTime now(){return ZonedDateTime.now(PunchRules.ZONE);}
    private String dayKey(LocalDate d){return DAILY_PREFIX+d;}
    private int mask(LocalDate d){return prefs.getInt(dayKey(d),0);}
    private String punchTime(LocalDate d,String a){return prefs.getString(dayKey(d)+"_"+a,"—");}
    private void updateClock(){ZonedDateTime n=now();date.setText(n.format(DateTimeFormatter.ofPattern("EEEE, dd MMMM yyyy",Locale.ENGLISH)));String shown=n.format(DateTimeFormatter.ofPattern("hh:mm:ss",Locale.ENGLISH));time.setText(shown);if(clockPeriod!=null)clockPeriod.setText(n.format(DateTimeFormatter.ofPattern("a",Locale.ENGLISH))+"  ·  MALAYSIA TIME");if(terminalConnection!=null&&!freshStatus())renderTerminal();}
    private int viewMask(LocalDate d){if(!liveMode)return mask(d);int m=0;if(liveRow!=null&&d.equals(liveDate))for(int i=0;i<8;i++)if(!"—".equals(val(liveRow,LIVE_FIELDS[i])))m|=1<<i;return m;}
    private String viewTime(LocalDate d,String action){if(!liveMode)return punchTime(d,action);int i=Integer.numberOfTrailingZeros(PunchRules.bit(action));return liveRow!=null&&d.equals(liveDate)&&i<8?val(liveRow,LIVE_FIELDS[i]):"—";}
    private boolean rule(String a,LocalDate d){
      if(!liveMode)return PunchRules.allowedLocal(a,mask(d),now().toLocalTime());
      if(!d.equals(liveDate)||payrollSession==null||payrollBusy||!(liveRow!=null||liveCanCreate&&"MAIN IN".equals(a)))return false;
      if(testWindow&&serverActions!=null){for(int i=0;i<serverActions.length();i++)if(a.equals(serverActions.optString(i)))return true;return false;}
      return PunchRules.allowed(a,viewMask(d),now().toLocalTime());
    }
    private String current(){return liveMode&&((liveRow==null&&!liveCanCreate)||!now().toLocalDate().equals(liveDate))?"LIVE DATA NOT READY":PunchRules.status(viewMask(now().toLocalDate()));}
    private boolean allowed(String a){if("TEST".equals(a))return true;if("LINK".equals(a))return !linked();ZonedDateTime n=now();return rule(a,n.toLocalDate());}
    private void selectAction(boolean breaks){
      if(busy)return;
      handler.removeCallbacks(returnToClock);
      clearMatch();smartFlow=false;actionSelected=true;managementOpen=false;showingBreak=breaks;feedback.setText("");showTab();
    }
    private void showHome(){
      if(busy||choosingAction)return;
      handler.removeCallbacks(returnToClock);
      clearMatch();smartFlow=false;actionSelected=false;managementOpen=false;feedback.setText("");showTab();
      View content=findViewById(android.R.id.content);
      if(content instanceof android.view.ViewGroup){
        android.view.ViewGroup group=(android.view.ViewGroup)content;
        if(group.getChildCount()>0&&group.getChildAt(0) instanceof ScrollView)((ScrollView)group.getChildAt(0)).smoothScrollTo(0,0);
      }
    }
    private void clearMatch(){cancelBalanceDraw();handler.removeCallbacks(hideBreakBalance);hideBreakBalance.run();balanceVisibleUntil=0;if(matchNet!=null){matchNet.setText("");matchNet.setVisibility(View.GONE);}matchVisible=false;pendingMatchId="";if(matchPhoto!=null)matchPhoto.setImageDrawable(null);if(matchName!=null)matchName.setText("");if(matchDetails!=null)matchDetails.setText("");if(matchId!=null)matchId.setText("");if(matchAction!=null)matchAction.setText("");if(matchIdentity!=null)matchIdentity.setVisibility(View.GONE);if(returnHint!=null)returnHint.setVisibility(View.GONE);}
    private android.graphics.Bitmap decodePhoto(JSONObject profile){
      if(profile==null)return null;
      try{
        String encoded=profile.optString("photo","");
        if(encoded.isEmpty()||encoded.length()>700000)return null;
        byte[] bytes=android.util.Base64.decode(encoded,android.util.Base64.DEFAULT);
        if(bytes.length>524288)return null;
        android.graphics.BitmapFactory.Options opts=new android.graphics.BitmapFactory.Options();opts.inJustDecodeBounds=true;
        android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
        if(opts.outWidth<=0||opts.outHeight<=0)return null;
        opts.inSampleSize=1;while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>512)opts.inSampleSize*=2;
        opts.inJustDecodeBounds=false;return android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
      }catch(Exception|OutOfMemoryError e){return null;}
    }
    private void acceptInsights(JSONObject data){
      insights=data;insightReceived=android.os.SystemClock.elapsedRealtime();updateInsights();
    }
    private String duration(long seconds){
      seconds=Math.max(0,seconds);return String.format(Locale.ENGLISH,"%02d:%02d:%02d",seconds/3600,(seconds/60)%60,seconds%60);
    }
    private String punchInsight(String action){
      if(insights==null)return "";
      String key="MAIN IN".equals(action)?"lateSeconds":"MAIN OUT".equals(action)?"earlySeconds":null;
      String result="";
      if(key!=null&&!insights.isNull(key)&&insights.optLong(key)>0)result+="\n"+("MAIN IN".equals(action)?"Late: ":"Early departure: ")+duration(insights.optLong(key));
      if("MAIN OUT".equals(action)&&insights.optLong("potentialOvertimeSeconds")>0)result+="\nExtra time for review: "+duration(insights.optLong("potentialOvertimeSeconds"));
      return result;
    }
    private void updateInsights(){
      if(shiftInfo==null)return;
      long elapsed=Math.max(0,(android.os.SystemClock.elapsedRealtime()-insightReceived)/1000);
      if(insights==null||elapsed>120){
        shiftInfo.setText(payrollSession==null?"Administrator registration required":payrollBusy?"Checking assigned shift…":"Payroll shift unavailable");
        breakInfo.setText("");warningsInfo.setVisibility(View.VISIBLE);warningsInfo.setText(payrollSession!=null&&!payrollBusy?"Reconnect / scan to retry. Offline punches are not saved.":"");return;
      }
      JSONObject shift=insights.optJSONObject("shift");
      String state=shift==null?"UNKNOWN":shift.optString("state");
      shiftInfo.setText("ASSIGNED".equals(state)?"SHIFT  "+shift.optString("start")+" – "+shift.optString("end"):("NON_WORKING".equals(state)?"Non-working roster":("OVERNIGHT_REVIEW".equals(state)?"Overnight shift • review":"No assigned shift available")));
      String active=insights.isNull("activeBreak")?"":insights.optString("activeBreak","");
      long add=active.isEmpty()?0:elapsed;
      String info=insights.isNull("usedSeconds")?"Break time needs review":"Break used: "+duration(insights.optLong("usedSeconds")+add);
      if(!insights.isNull("allowanceSeconds"))info+="\nAllowance: "+duration(insights.optLong("allowanceSeconds"));
      if(!insights.isNull("remainingBreakSeconds")){
        long remaining=insights.optLong("remainingBreakSeconds")-add;
        info+="\n"+(active.isEmpty()?"":displayAction(active+" IN")+" • ")+(remaining<0?"Exceeded: ":"Remaining: ")+duration(Math.abs(remaining));
        breakInfo.setTextColor(remaining<0?GOLD:TEAL);
      }else{info+="\nNo configured break allowance";breakInfo.setTextColor(TEAL);}
      if(!insights.isNull("plannedNetSeconds"))info+="\nPlanned net: "+duration(insights.optLong("plannedNetSeconds"));
      if(!insights.isNull("actualNetSeconds"))info+="\nRecorded net (as of last sync): "+duration(insights.optLong("actualNetSeconds"));
      breakInfo.setText(info);
      StringBuilder warnings=new StringBuilder();
      JSONArray arr=insights.optJSONArray("warnings");
      if(arr!=null)for(int i=0;i<arr.length();i++){if(warnings.length()>0)warnings.append("\n");warnings.append(arr.optString(i));}
      for(String key:new String[]{"lateSeconds","earlySeconds","potentialOvertimeSeconds"}){
        if(insights.optLong(key)>0){if(warnings.length()>0)warnings.append("\n");warnings.append("lateSeconds".equals(key)?"Late: ":"earlySeconds".equals(key)?"Early departure: ":"Extra time (review only): ").append(duration(insights.optLong(key)));}
      }
      warningsInfo.setText(warnings.toString());
      warningsInfo.setVisibility(warnings.length()>0?View.VISIBLE:View.GONE);
    }
    private void displayMatch(JSONObject profile,android.graphics.Bitmap bitmap,String action,String stamp){
      renderMatchIdentity(profile,bitmap,action,stamp);
      matchHeadline.setText(UltraReceipt.greeting(action));matchSaveStatus.setText("Punch recorded");matchSaveStatus.setTextColor(TEAL);if(matchSymbol!=null){matchSymbol.setText("✓");matchSymbol.setTextColor(TEAL);matchSymbol.setBackground(SapphireTerminalArt.success(getResources().getDisplayMetrics().density));}
    }
    // A one-second informational balance, only during this employee's return receipt.
    private void showBreakBalance(String action,String stamp,JSONObject snapshot){
      if(!BreakBalance.isReturn(action)||!matchVisible||!foreground||matchBreakBalance==null)return;
      cancelBalanceDraw();handler.removeCallbacks(hideBreakBalance);
      BreakBalance.Result balance=snapshot==null?null:BreakBalance.calculate(
        snapshot.optLong("allowanceSeconds",-1),snapshot.optLong("previousUsedSeconds",-1),
        snapshot.optLong("breakStartSeconds",-1),snapshot.optString("source",""),stamp);
      final int amber=0xffffcf70,red=0xffff777b;
      if(balance==null){
        matchBalanceTitle.setText("BREAK BALANCE");matchBreakBalance.setText("Unavailable");matchBreakBalance.setTextColor(amber);
        matchBalanceDetails.setText("");matchBalanceSource.setText("Check assigned allowance");balanceProgress.setVisibility(View.GONE);
      }else{
        boolean exceeded=balance.remainingSeconds<0;int color=exceeded?red:TEAL;
        matchBalanceTitle.setText(exceeded?"BREAK ALLOWANCE EXCEEDED":"REMAINING BREAK BALANCE");
        matchBreakBalance.setText(UltraReceipt.duration(Math.abs(balance.remainingSeconds)));matchBreakBalance.setTextColor(color);
        matchBalanceDetails.setText("Used "+UltraReceipt.duration(balance.usedSeconds)+"  •  Allowance "+UltraReceipt.duration(balance.allowanceSeconds));
        matchBalanceSource.setText(balance.provisional?"Provisional branch allowance":"Estimated · assigned allowance");
        balanceProgress.setProgressTintList(android.content.res.ColorStateList.valueOf(color));
        balanceProgress.setProgress(balance.remainingPercent());balanceProgress.setVisibility(View.VISIBLE);
      }
      balanceCard.setVisibility(View.VISIBLE);
      // Start the display interval only when the receipt participates in a visible frame.
      balanceDrawListener=()->{
        if(!foreground||!matchVisible){cancelBalanceDraw();return true;}
        if(!balanceCard.isShown()||balanceCard.getWidth()==0||balanceCard.getHeight()==0)return true;
        cancelBalanceDraw();
        handler.removeCallbacks(returnToClock);
        balanceVisibleUntil=android.os.SystemClock.uptimeMillis()+BREAK_BALANCE_VISIBLE_MS;
        handler.postDelayed(hideBreakBalance,BREAK_BALANCE_VISIBLE_MS);
        handler.postDelayed(returnToClock,BREAK_BALANCE_VISIBLE_MS);
        return true;
      };
      balanceCard.getViewTreeObserver().addOnPreDrawListener(balanceDrawListener);
    }
    private void showDepartureNet(String action,String stamp,JSONObject snapshot){
      if(!"MAIN OUT".equals(action)||!matchVisible||!foreground||matchNet==null)return;
      String summary=UltraReceipt.departureSummary(snapshot==null?-1:snapshot.optLong("mainInSeconds",-1),
        snapshot==null?-1:snapshot.optLong("completedBreakSeconds",-1),stamp);
      android.text.SpannableString styled=new android.text.SpannableString(summary);
      int last=summary.lastIndexOf('\n');
      if(last>=0)styled.setSpan(new android.text.style.RelativeSizeSpan(1.45f),last+1,summary.length(),android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
      matchNet.setText(styled);
      matchNet.setVisibility(View.VISIBLE);
    }
    private void animateReceiptConfirmation(){
      if(matchSymbol==null)return;
      matchSymbol.animate().cancel();matchSymbol.setScaleX(.86f);matchSymbol.setScaleY(.86f);
      matchSymbol.animate().scaleX(1f).scaleY(1f).setDuration(180).start();
    }
    private void renderMatchIdentity(JSONObject profile,android.graphics.Bitmap bitmap,String action,String stamp){
      matchVisible=true;
      String name=profile==null?EMPLOYEE:profile.optString("name",EMPLOYEE);
      matchName.setText(name);matchId.setText("Employee ID · "+EMPLOYEE);matchAction.setText(displayAction(action));styleReceiptAction(action);matchDetails.setText(TerminalPresentation.recordedClock(stamp)+" MYT");
      matchPhoto.setImageBitmap(bitmap);matchPhoto.setVisibility(bitmap==null?View.GONE:View.VISIBLE);
      if(matchPhotoFrame!=null)matchPhotoFrame.setVisibility(bitmap==null?View.GONE:View.VISIBLE);
      photoNotice.setText("Payroll photo unavailable");photoNotice.setVisibility(bitmap==null?View.VISIBLE:View.GONE);
    }
    private void styleReceiptAction(String action){
      int top,bottom,edge;
      switch(UltraReceipt.kind(action)){
        case 1:top=0xff135e48;bottom=0xff083a34;edge=0xff42e8a6;break;
        case 2:top=0xff164d7c;bottom=0xff0a294e;edge=0xff64cfff;break;
        case 3:top=0xff135854;bottom=0xff092f3c;edge=0xff3aebdb;break;
        case 4:top=0xff5d4725;bottom=0xff302818;edge=0xffffce69;break;
        default:top=0xff493b26;bottom=0xff30251d;edge=0xffffce69;break;
      }
      matchAction.setTextColor(edge);matchAction.setBackground(raised(top,bottom,edge,12));
    }
    // A subtle glow pulse is decorative; it never changes eligibility.
    private void setSensorPulse(boolean active){
      if(scanButton==null)return;
      active=active&&foreground&&android.animation.ValueAnimator.areAnimatorsEnabled();
      if(active&&sensorPulse==null){
        sensorPulse=android.animation.ObjectAnimator.ofPropertyValuesHolder(scanButton,
          android.animation.PropertyValuesHolder.ofFloat(View.SCALE_X,1f,1.025f),
          android.animation.PropertyValuesHolder.ofFloat(View.SCALE_Y,1f,1.025f));
        sensorPulse.setDuration(950);sensorPulse.setRepeatCount(android.animation.ValueAnimator.INFINITE);
        sensorPulse.setRepeatMode(android.animation.ValueAnimator.REVERSE);sensorPulse.start();
      }else if(!active&&sensorPulse!=null){
        sensorPulse.cancel();sensorPulse=null;scanButton.setScaleX(1f);scanButton.setScaleY(1f);
      }
    }
    private void refreshAfterPunch(){if(foreground&&!busy)loadPayroll();}
    private void returnAfterPunch(){if(balanceDrawListener!=null&&matchVisible){handler.postDelayed(returnToClock,100);return;}long remaining=balanceVisibleUntil-android.os.SystemClock.uptimeMillis();if(matchVisible&&remaining>0){handler.postDelayed(returnToClock,remaining);return;}if(!busy&&!managementOpen)showHome();}
    private void showTab(){
      boolean home=!managementOpen&&!matchVisible;
      tabs.setVisibility(home?View.VISIBLE:View.GONE);
      royalClock.setVisibility(home?View.VISIBLE:View.GONE);
      if(heroDivider!=null)heroDivider.setVisibility(managementOpen?View.GONE:View.VISIBLE);
      if(kioskFooter!=null)kioskFooter.setVisibility(home?View.VISIBLE:View.GONE);
      if(dualThumbGuide!=null)dualThumbGuide.setVisibility(View.GONE); // AS608 thumb guidance remains in its lab; pilot does not identify thumbs
      if(matchIdentity!=null)matchIdentity.setVisibility(matchVisible?View.VISIBLE:View.GONE);
      if(returnHint!=null)returnHint.setVisibility(matchVisible?View.VISIBLE:View.GONE);
      insightPanel.setVisibility(View.GONE);profilePanel.setVisibility(View.GONE);
      terminalPanel.setVisibility(View.GONE);timelinePanel.setVisibility(View.GONE);
      mainPanel.setVisibility(View.GONE);breakPanel.setVisibility(View.GONE);
      managementPanel.setVisibility(managementOpen?View.VISIBLE:View.GONE);
      boolean registered=payrollSession!=null&&linked();
      managementButton.setText("Administrator");
      managementButton.setContentDescription(queuePending?"Administrator • pending attendance review":registered?"Administrator":"Administrator registration");
      managementButton.setVisibility(home?View.VISIBLE:View.GONE);
      homeButton.setVisibility(managementOpen?View.VISIBLE:View.GONE);
      feedback.setVisibility(!matchVisible&&feedback.length()>0?View.VISIBLE:View.GONE);
      matchCard.setVisibility(matchVisible?View.VISIBLE:View.GONE);
      enable(homeButton,!busy);enable(managementButton,home&&!busy);
      updateCapturePanel();
    }
    // Monotonic local countdown only; a valid server grant is still mandatory.
    private void selectIntent(String intent){
      if(busy||queuePending||(!"MAIN".equals(intent)&&!"BREAK".equals(intent)))return;
      if(!intent.equals(selectedIntent)){selectedIntent=intent;invalidatePreparedChallenge();nextWarmAt=Math.max(android.os.SystemClock.elapsedRealtime(),cooldownUntil);}
      updateCapturePanel();warmChallenge();
    }
    private static String displayAction(String action){
      return action.replace("MORNING IN","BREAK 1 START").replace("MORNING OUT","BREAK 1 END")
        .replace("AFTERNOON IN","BREAK 2 START").replace("AFTERNOON OUT","BREAK 2 END")
        .replace("EVENING IN","BREAK 3 START").replace("EVENING OUT","BREAK 3 END");
    }
    private void updateCapturePanel(){
      if(captureState==null||captureProgress==null||lastCaptureStatus==null)return;
      long at=android.os.SystemClock.elapsedRealtime();
      int seconds=QueuedPunchProtocol.cooldownSeconds(cooldownUntil,at);
      queueGrantReady=instantReady(at);
      boolean home=!managementOpen&&!matchVisible, registered=payrollSession!=null&&linked();
      String label,status,buttonText;
      if(queuePending){label="SYNC PENDING";status=queueMessage.isEmpty()?"Attendance pending • automatic sync":queueMessage;buttonText="SYNC PENDING";}
      else if(busy){label="VERIFYING";status="Complete fingerprint verification";buttonText="VERIFYING";}
      else if(!registered){label="DEVICE SETUP";status="Register to enable instant capture";buttonText="NOT READY";}
      else if(queueEncryptionFailed){label="STORAGE ERROR";status="Secure local storage unavailable • administrator review";buttonText="NOT READY";}
      else if(seconds>0){label="PLEASE WAIT";status="Next scan available after cooldown";buttonText=seconds+"s";}
      else if(selectedIntent.isEmpty()){label="CHOOSE PUNCH TYPE";status="MAIN for arrival / departure · BREAK for start / return";buttonText="SELECT ABOVE";}
      else if(queueGrantReady){label="READY TO SCAN";status=displayAction(preparedChallenge.action)+" · Ready to scan";buttonText="SCAN\nFINGERPRINT";}
      else{label="PREPARING SCAN";status=!queueEncryptionReady?"Preparing encrypted local storage…":warmStatus;buttonText="PREPARING";}
      boolean green=queueGrantReady&&!queuePending;
      if(queuePending&&seconds>0)status+="\nCooldown: "+seconds+"s";
      captureState.setText(label);captureState.setTextColor(green?TEAL:GOLD);captureState.setVisibility(green?View.GONE:View.VISIBLE);
      queueStatus.setText(status);queueStatus.setTextColor(green?TEAL:queuePending||queueEncryptionFailed?AMBER:GOLD);
      captureProgress.setVisibility(seconds>0?View.VISIBLE:View.GONE);captureProgress.setProgress(30-seconds);
      boolean lastSaved=!queuePending&&(queueMessage.startsWith("Last punch synchronized")||queueMessage.startsWith("Punch saved for administrator review")||queueMessage.startsWith("Pending punch reviewed"));
      lastCaptureStatus.setText(lastSaved?queueMessage:"");lastCaptureStatus.setVisibility(lastSaved?View.VISIBLE:View.GONE);
      lastCaptureStatus.setTextColor(queueMessage.startsWith("Last punch synchronized")?TEAL:GOLD);
      boolean eligible=home&&!busy&&!queuePending&&registered&&ready()&&seconds==0;
      // Primary scanner uses only the pre-authorized path.
      scanButton.setText(buttonText);scanButton.setContentDescription(label+". "+status+(seconds>0?". "+seconds+" seconds remaining":""));
      enable(scanButton,eligible&&queueGrantReady);setSensorPulse(eligible&&queueGrantReady);
      if(seconds>0&&!busy)scanButton.setAlpha(.8f);
      onlineFallback.setVisibility(View.GONE);enable(onlineFallback,false);
      enable(intentMain,home&&!busy&&!queuePending&&registered);enable(intentBreak,home&&!busy&&!queuePending&&registered);
      styleIntent(intentMain,"MAIN","Arrival / Departure","MAIN".equals(selectedIntent));
      styleIntent(intentBreak,"BREAK","Start / Return","BREAK".equals(selectedIntent));
    }
    private void styleIntent(Button b,String title,String subtitle,boolean selected){
      if(!b.getText().toString().equals(title+(selected?" ✓":"")+"\n"+subtitle)){
        String line=title+(selected?" ✓":"")+"\n"+subtitle;
        android.text.SpannableString styled=new android.text.SpannableString(line);
        styled.setSpan(new android.text.style.RelativeSizeSpan(.67f),line.indexOf('\n')+1,line.length(),android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        b.setText(styled);
        b.setTextColor(selected?BG:INK);
        boolean main="MAIN".equals(title);
        b.setBackground(selected?(main?raised(0xff65f7ff,0xff24dce9,0xffaefbff,14):raised(0xff78f1be,0xff39e992,0xffa2f9d8,14)):(main?raised(0xff34414c,0xff1a242e,0xffac9367,14):raised(0xff133f48,0xff0a2939,0xff398d92,14)));
        android.graphics.drawable.Drawable icon=SapphireTerminalArt.intentIcon("MAIN".equals(title),selected?BG:INK);
        int iconSize=dp(royalWide?28:22);icon.setBounds(0,0,iconSize,iconSize);b.setCompoundDrawables(null,icon,null,null);b.setCompoundDrawablePadding(dp(2));
        b.setSelected(selected);
      }
    }
    @Override public void onBackPressed(){if(busy)return;if(actionSelected||managementOpen)showHome();else super.onBackPressed();}

    private void migrateLegacy(){
      if(prefs.getBoolean("v13_migrated",false))return;
      SharedPreferences.Editor e=prefs.edit();
      String[] rows=prefs.getString("history","").split("\n");
      java.util.Map<LocalDate,Integer> days=new java.util.HashMap<>();
      for(int i=rows.length-1;i>=0;i--){
        String[] p=rows[i].split("  •  ");
        if(p.length!=3||!EMPLOYEE.equals(p[1]))continue;
        String a="CLOCK IN".equals(p[2])?"MAIN IN":"CLOCK OUT".equals(p[2])?"MAIN OUT":null;
        if(a==null)continue; // legacy generic breaks stay in history, not guessed as a named period
        try{
          LocalDateTime t=LocalDateTime.parse(p[0],DATE_FORMAT);LocalDate d=t.toLocalDate();
          int m=days.getOrDefault(d,0);int bit=PunchRules.bit(a);
          if((m&bit)==0){days.put(d,m|bit);e.putString(dayKey(d)+"_"+a,t.format(DateTimeFormatter.ofPattern("HH:mm:ss",Locale.ENGLISH)));}
        }catch(Exception ignored){}
      }
      for(java.util.Map.Entry<LocalDate,Integer> item:days.entrySet())e.putInt(dayKey(item.getKey()),item.getValue());
      e.putBoolean("v13_migrated",true).commit();
    }
    private void clearTestHistory(){
      SharedPreferences.Editor e=prefs.edit().remove("state").remove("history");
      for(String k:prefs.getAll().keySet())if(k.startsWith(DAILY_PREFIX))e.remove(k);
      e.apply();
    }
    @SuppressWarnings("deprecation")
    private String capability(){
      FingerprintManager f=getSystemService(FingerprintManager.class);
      if(f==null||!f.isHardwareDetected())return "No fingerprint hardware detected by Android. This tablet may not support the fingerprint test.";
      if(!f.hasEnrolledFingerprints())return "Fingerprint sensor detected. Enroll a fingerprint in device settings before testing.";
      if(Build.VERSION.SDK_INT>=30){
        BiometricManager m=getSystemService(BiometricManager.class);
        if(m==null||m.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)!=BiometricManager.BIOMETRIC_SUCCESS)return "Sensor enrolled; strong biometric authentication is currently unavailable.";
      }
      return "Fingerprint hardware detected and enrolled. Android controls verification; it does not reveal fingerprint identity.";
    }
    @SuppressWarnings("deprecation")
    private boolean ready(){
      FingerprintManager f=getSystemService(FingerprintManager.class);
      if(f==null||!f.isHardwareDetected()||!f.hasEnrolledFingerprints())return false;
      if(Build.VERSION.SDK_INT>=30){BiometricManager m=getSystemService(BiometricManager.class);return m!=null&&m.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS;}
      return true;
    }
    private KeyStore keyStore() throws Exception {KeyStore k=KeyStore.getInstance("AndroidKeyStore");k.load(null);return k;}
    private void deleteKey(){try{keyStore().deleteEntry(KEY_ALIAS);}catch(Exception ignored){}}
    private Signature signature() throws Exception {
      PrivateKey key=(PrivateKey)keyStore().getKey(KEY_ALIAS,null);
      if(key==null)throw new IllegalStateException("No biometric key");
      Signature sig=Signature.getInstance("SHA256withECDSA");sig.initSign(key);return sig;
    }
    private boolean linked(){if(!prefs.getBoolean("linked",false))return false;try{signature();return true;}catch(Exception ex){return false;}}
    private void generateKey() throws Exception {
      deleteKey();
      KeyGenParameterSpec.Builder spec=new KeyGenParameterSpec.Builder(KEY_ALIAS,KeyProperties.PURPOSE_SIGN)
        .setAlgorithmParameterSpec(new java.security.spec.ECGenParameterSpec("secp256r1"))
        .setDigests(KeyProperties.DIGEST_SHA256).setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
      if(Build.VERSION.SDK_INT>=30)spec.setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG);
      else spec.setUserAuthenticationValidityDurationSeconds(-1);
      KeyPairGenerator gen=KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC,"AndroidKeyStore");gen.initialize(spec.build());gen.generateKeyPair();
    }
    private void refresh(){
      if(isDestroyed())return;
      device.setText(Build.MANUFACTURER+" "+Build.MODEL+"  •  Android "+Build.VERSION.RELEASE+"\n"+capability());
      state.setText(current());
      modeStatus.setText(payrollSession==null?"ADMIN REGISTRATION REQUIRED":current().equals("LIVE DATA NOT READY")?"PAYROLL NOT READY":testWindow&&now().toLocalDate().equals(liveDate)?"LIVE TEST TODAY • REAL PAYROLL":"LIVE PAYROLL • HED2073");
      liveToggle.setText(liveMode?"Return to local test":"Enable live pilot");
      enable(liveToggle,!busy&&!queuePending&&!payrollBusy&&(liveMode||payrollSession!=null&&linked()));
      enable(copyKey,!busy&&linked());
      updatePayrollControls();
      history.setText(prefs.getString("history","No pilot punches recorded."));
      boolean hasLink=linked();
      linkStatus.setText(hasLink?"Device linked • local pilot only":prefs.getBoolean("linked",false)?"Link invalid or unavailable. Re-link required.":"Not linked • verify your device to begin");
      linkStatus.setTextColor(hasLink?TEAL:GOLD);
      boolean enabled=!busy&&ready();
      enable(bioTest,enabled);enable(link,enabled&&!hasLink);enable(unlink,!busy&&!queuePending&&prefs.getBoolean("linked",false));
      ZonedDateTime n=now();LocalDate d=n.toLocalDate();int m=viewMask(d);String next=PunchRules.nextMain(m);
      in.setVisibility("MAIN IN".equals(next)?View.VISIBLE:View.GONE);out.setVisibility("MAIN OUT".equals(next)?View.VISIBLE:View.GONE);
      enable(in,enabled&&hasLink&&rule("MAIN IN",d));enable(out,enabled&&hasLink&&rule("MAIN OUT",d));
      String timing=testWindow&&d.equals(liveDate)?"LIVE TEST • Actual payroll times • Today only":"IN: 05:00–00:00  •  OUT: 14:00–00:00 (MYT)";
      String extra="COMPLETE".equals(next)?"Completed for today.":("MAIN IN".equals(next)?(PunchRules.mainInWindow(n.toLocalTime())?"Ready for IN.":"IN unavailable outside its time window."):(PunchRules.mainOutWindow(n.toLocalTime())?"Ready for OUT.":"OUT opens at 2:00 PM."));
      if(testWindow&&d.equals(liveDate)&&!"COMPLETE".equals(next))extra="MAIN IN, then all 3 break pairs, then MAIN OUT. "+(rule(next,d)?"Ready.":"Complete required preceding steps or check payroll status.");
      if(!hasLink||payrollSession==null)extra+=" Register in Administrator setup.";if(liveMode&&liveRow==null)extra+=liveCanCreate&&d.equals(liveDate)?" First verified MAIN IN creates today’s row.":" Refresh the live payroll card in Setup / Management.";
      mainStatus.setText(timing+"\nIN: "+viewTime(d,"MAIN IN")+"  |  OUT: "+viewTime(d,"MAIN OUT")+"\n"+extra);
      for(int i=0;i<6;i++)enable(breakButtons[i],enabled&&hasLink&&rule(PunchRules.ACTIONS[i+2],d));
      for(int i=0;i<3;i++)breakTimes[i].setText("IN: "+viewTime(d,PunchRules.ACTIONS[i*2+2])+"  |  OUT: "+viewTime(d,PunchRules.ACTIONS[i*2+3]));
      enable(reset,!busy);enable(enroll,!busy);showTab();
    }
    private boolean freshStatus(){
      return confirmedStatus&&payrollSession!=null&&!payrollBusy&&now().toLocalDate().equals(liveDate)
        &&prefs.getLong("device_expires_v19",0)>System.currentTimeMillis()
        &&android.os.SystemClock.elapsedRealtime()-statusReceived<=120000;
    }
    private java.util.List<String> arrayStrings(JSONArray array){
      java.util.List<String> result=new java.util.ArrayList<>();
      if(array!=null)for(int i=0;i<array.length();i++)result.add(array.optString(i));
      return result;
    }
    private java.util.List<String> choices(){return arrayStrings(smartChoices);}
    private void renderTerminal(){
      if(terminalConnection==null||timelineText==null||terminalActions[7]==null)return;
      boolean fresh=freshStatus();
      terminalConnection.setText(payrollSession==null?"Registration required":prefs.getLong("device_expires_v19",0)<=System.currentTimeMillis()?"Registration expired":payrollBusy?"Checking payroll…":fresh?"● Payroll verified":"Payroll status unverified · retrying");
      terminalConnection.setTextColor(fresh?TEAL:GOLD);
      boolean actionable=!busy&&!queuePending&&!choosingAction&&!actionSelected&&!managementOpen&&fresh&&ready()&&linked();
      LocalDate day=now().toLocalDate();
      String[] punches=new String[8];
      for(int i=0;i<8;i++){
        String action=PunchRules.ACTIONS[i];punches[i]=fresh?viewTime(day,action):"—";
        terminalTimes[i].setText(TerminalPresentation.hasTime(punches[i])?"Recorded  "+punches[i]:fresh?(choices().contains(action)?"Available":"Not recorded • unavailable"):"Status unavailable");
        terminalTimes[i].setTextColor(TerminalPresentation.hasTime(punches[i])?TEAL:MUTED);
        enable(terminalActions[i],TerminalPresentation.eligible(action,actionable,fresh,choices())&&!TerminalPresentation.hasTime(punches[i]));
      }
      timelineText.setText(fresh?TerminalPresentation.timeline(punches):"Payroll status unavailable. Scan or refresh to retry.");
      if(!fresh&&!matchVisible){state.setText("STATUS UNAVAILABLE");}
    }
    private void enable(Button b,boolean e){b.setEnabled(e);b.setAlpha(e?1f:.45f);}
    private void openSettings(){try{if(Build.VERSION.SDK_INT>=30){Intent i=new Intent(Settings.ACTION_BIOMETRIC_ENROLL);i.putExtra(Settings.EXTRA_BIOMETRIC_AUTHENTICATORS_ALLOWED,BiometricManager.Authenticators.BIOMETRIC_STRONG);startActivity(i);}else startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS));}catch(Exception e){try{startActivity(new Intent(Settings.ACTION_SETTINGS));}catch(Exception ignored){feedback.setText("Open Settings manually to enroll a fingerprint.");}}}
    private void authenticate(final String action){
      if(queuePending){feedback.setText("Resolve pending attendance before another pilot punch.");return;}
      handler.removeCallbacks(returnToClock);
      final boolean sensorTest="TEST".equals(action), setup="LINK".equals(action);
      if(liveMode&&!sensorTest&&!setup){requestLivePunch(action);return;}
      if(busy||!ready()||!allowed(action)||(!sensorTest&&!setup&&!linked()))return;
      final LocalDate actionDay=now().toLocalDate();
      busy=true;final long token=++generation;cancellation=new CancellationSignal();refresh();feedback.setText("Waiting for Android biometric verification…");
      try{
        if(setup){prefs.edit().remove("linked").apply();generateKey();}
        final Signature sig=sensorTest?null:signature();
        final byte[] challenge=new byte[32];new SecureRandom().nextBytes(challenge);
        BiometricPrompt.Builder builder=new BiometricPrompt.Builder(this)
          .setTitle(sensorTest?"Hasani sensor test":setup?"Link device • "+EMPLOYEE:action+" • "+EMPLOYEE)
          .setSubtitle("Personal device biometric verification")
          .setDescription("Local pilot only. No payroll update.")
          .setNegativeButton("Cancel",getMainExecutor(),(d,w)->finishAttempt(token,"Cancelled. Nothing saved."));
        if(Build.VERSION.SDK_INT>=30)builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        BiometricPrompt.AuthenticationCallback callback=new BiometricPrompt.AuthenticationCallback(){
          public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r){
            if(!active(token))return;
            if(Build.VERSION.SDK_INT>=30&&r.getAuthenticationType()!=BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC){finishAttempt(token,"Non-biometric result rejected.");return;}
            if(sensorTest){finishAttempt(token,"Device biometric verified. No attendance record created.");return;}
            try{
              if(r.getCryptoObject()==null||r.getCryptoObject().getSignature()==null)throw new IllegalStateException("No authenticated signature");
              Signature verified=r.getCryptoObject().getSignature();verified.update(challenge);
              byte[] signed=verified.sign();
              Signature checker=Signature.getInstance("SHA256withECDSA");checker.initVerify(keyStore().getCertificate(KEY_ALIAS));checker.update(challenge);
              if(!checker.verify(signed))throw new SecurityException("Challenge verification failed");
              if(setup){prefs.edit().putBoolean("linked",true).apply();finishAttempt(token,"Device linked to "+EMPLOYEE+" for this local pilot.");return;}
              ZonedDateTime stamp=now();
              if(!actionDay.equals(stamp.toLocalDate())||!PunchRules.allowedLocal(action,mask(actionDay),stamp.toLocalTime())||!prefs.getBoolean("linked",false)){finishAttempt(token,"Punch no longer valid. Nothing saved.");return;}
              if(!save(action,stamp)){finishAttempt(token,"Local save failed. Check history before retrying.");return;}
              finishAttempt(token,"LOCAL SAVED • "+action+" • "+stamp.format(DateTimeFormatter.ofPattern("HH:mm:ss",Locale.ENGLISH))+" MYT • Not sent to payroll.");
            }catch(Exception e){finishAttempt(token,"Biometric key verification failed. Nothing saved; re-link if needed.");}
          }
          public void onAuthenticationFailed(){if(active(token))feedback.setText("Not recognized. Please try again.");}
          public void onAuthenticationError(int code,CharSequence msg){finishAttempt(token,"Not verified: "+msg+". Nothing saved.");}
        };
        if(sensorTest)builder.build().authenticate(cancellation,getMainExecutor(),callback);
        else builder.build().authenticate(new BiometricPrompt.CryptoObject(sig),cancellation,getMainExecutor(),callback);
      }catch(Exception e){finishAttempt(token,"Biometric key or prompt unavailable. Nothing saved; re-link if needed.");}
    }
    private String publicKey() throws Exception {return android.util.Base64.encodeToString(keyStore().getCertificate(KEY_ALIAS).getPublicKey().getEncoded(),android.util.Base64.NO_WRAP);}
    private void captureLiveRow(JSONArray rows,JSONObject pilot){
      liveRow=null;liveCanCreate=false;testWindow=false;serverActions=null;smartChoices=null;confirmedStatus=false;liveDate=now().toLocalDate();
      if(pilot==null||!liveDate.toString().equals(pilot.optString("date"))){acceptInsights(null);return;}
      confirmedStatus=true;statusReceived=android.os.SystemClock.elapsedRealtime();
      JSONObject plan=pilot.optJSONObject("smartPlan");smartChoices=plan==null?null:plan.optJSONArray("choices");
      acceptInsights(pilot.optJSONObject("insights"));
      testWindow=pilot.optBoolean("testWindow",false);serverActions=pilot.optJSONArray("allowedActions");
      for(int i=0;i<rows.length();i++){JSONObject r=rows.optJSONObject(i);if(r!=null&&r.optString("attendance_date").startsWith(liveDate.toString())){liveRow=r;break;}}
      // A confirmed empty day is distinct from a failed or stale read.
      liveCanCreate=liveRow==null&&!pilot.optBoolean("hasRow")&&pilot.optBoolean("canCreateRow");
      if(liveCanCreate)payrollStatus.setText("LIVE READY • No row today. First verified MAIN IN creates it.");
      else if(liveRow==null)payrollStatus.setText("LIVE NOT READY • Today's record is unavailable. Ask payroll admin to review.");
      if(insights!=null){
        JSONObject fallback=insights.optJSONObject("fallback"),reconciliation=insights.optJSONObject("reconciliation");
        if(fallback!=null&&fallback.has("durationMinutes")){
          payrollStatus.append("\nUnassigned shift • branch fallback: "+fallback.optInt("durationMinutes")+" min gross, "+fallback.optInt("breakAllowanceMinutes")+" min provisional break allowance");
        }
        if(reconciliation!=null&&"PENDING_SHIFT".equals(reconciliation.optString("state")))payrollStatus.append("\nActual punches retained • awaiting assigned roster for reconciliation.");
      }
    }
    private JSONObject verifiedPilotStatus(PayrollApi.Session session) throws Exception {
      JSONObject st=PayrollApi.https("/api/attendance-pilot/device/status",session.token,null);
      if(!st.optBoolean("ok"))throw new SecurityException("Server did not confirm pilot access.");
      if(!publicKey().equals(st.optString("publicKey")))throw new SecurityException("Device public key does not match Render. Copy the current key and update Render.");
      if(!now().toLocalDate().toString().equals(st.optString("date")))throw new SecurityException("Server date differs from device Malaysia date.");
      if(!EMPLOYEE.equals(st.optString("employeeId")))throw new SecurityException("Unexpected registered employee.");
      return st;
    }
    private void reportPilotTelemetry(PayrollApi.Session session){
      if(!telemetryBusy.compareAndSet(false,true))return;
      try{telemetryWorker.execute(()->{try{
        JSONObject capabilities=PayrollApi.https("/api/attendance-pilot/device/telemetry-capabilities",session.token,null);
        if(!capabilities.optBoolean("ok")||!capabilities.optBoolean("telemetryUploadEnabled"))return;
        String version=getPackageManager().getPackageInfo(getPackageName(),0).versionName;
        if(version==null||!version.matches("[-a-zA-Z0-9._+]{1,64}"))return;
        JSONObject report=new JSONObject().put("apkVersion",version).put("localPending",queueStore.hasPending()?1:0);
        PayrollApi.https("/api/attendance-pilot/device/telemetry",session.token,report);
      }catch(Exception ignored){/* Monitoring failure must never invalidate payroll status. */}
      finally{telemetryBusy.set(false);}});}catch(java.util.concurrent.RejectedExecutionException ignored){telemetryBusy.set(false);}
    }
    private void enableLivePilot(){
      if(busy||payrollBusy||payrollSession==null||!linked())return;
      final PayrollApi.Session session=payrollSession;final long epoch=++payrollEpoch;
      payrollBusy=true;payrollStatus.setText("Checking secure pilot access…");refresh();
      payrollWorker.execute(()->{try{
        verifiedPilotStatus(session);
        runOnUiThread(()->{if(isDestroyed()||epoch!=payrollEpoch)return;payrollBusy=false;liveMode=true;liveRow=null;payrollMonth=YearMonth.now(PunchRules.ZONE);loadPayroll();});
      }catch(Exception e){runOnUiThread(()->{if(isDestroyed()||epoch!=payrollEpoch)return;payrollBusy=false;payrollStatus.setText("Live pilot not ready: "+pilotError(e)+". Local mode unchanged.");refresh();});}});
    }
    private String pilotError(Exception e){
      if(e instanceof PayrollApi.Failure||e instanceof SecurityException)return e.getMessage();
      return "Connection or device key unavailable; check internet and device link";
    }
    private PreparedChallenge requestAutomaticChallenge(PayrollApi.Session session,long requestedAt,boolean queued,String intent)throws Exception {
      JSONObject body=new JSONObject().put("automatic",true).put("queuedCapture",queued).put("flexibleReview",queued);
      if(!intent.isEmpty())body.put("intent",intent);
      JSONObject result=PayrollApi.https("/api/attendance-pilot/device/challenge",session.token,body);
      if(!intent.equals(result.optString("intent","")))throw new SecurityException("Punch intent not confirmed");
      final long received=android.os.SystemClock.elapsedRealtime();
      String action=result.optString("action"),challenge=result.optString("challenge"),day=result.optString("date");
      if(!result.optBoolean("ok")||!QueuedPunchProtocol.validQueueAction(action)||(intent.isEmpty()&&!QueuedPunchProtocol.reviewAction(action)&&challenge.isEmpty())||!day.equals(now().toLocalDate().toString()))throw new SecurityException("Automatic challenge unavailable");
      String grant=result.optString("queueGrant",""),grantId=result.optString("grantId","");
      long server=result.optLong("serverTimeMs",0);
      if(grant.length()>4096||!grantId.matches("[-_a-zA-Z0-9]{32}")||server<=0||result.optLong("captureWindowMs",0)!=QueuedPunchProtocol.CAPTURE_WINDOW_MS||
         received<requestedAt||received-requestedAt>20000){grant="";grantId="";server=0;}
      if((!intent.isEmpty()||QueuedPunchProtocol.reviewAction(action))&&(!queued||grant.isEmpty()))throw new SecurityException("Review capture authorization unavailable");
      return new PreparedChallenge(session,action,challenge,day,requestedAt,received,server,grant,grantId,result.optJSONObject("breakReturnSnapshot"),result.optJSONObject("departureSnapshot"));
    }
    private boolean instantReady(long at){
      PreparedChallenge c=preparedChallenge;
      return !selectedIntent.isEmpty()&&QueuedPunchProtocol.cooldownSeconds(cooldownUntil,at)==0&&!queuePending&&!busy&&queueEncryptionReady&&c!=null&&c.session==payrollSession&&
        QueuedPunchProtocol.readyForPrompt(c.grant,c.serverAt,c.requestedAt,c.receivedAt,at,c.day,now().toLocalDate().toString());
    }
    private void invalidatePreparedChallenge(){preparedChallenge=null;queueGrantReady=false;warmingFuture=null;warmingSession=null;warmEpoch++;warmStatus="Preparing secure instant capture…";}
    private void warmChallenge(){
      final long at=android.os.SystemClock.elapsedRealtime();
      boolean fresh=instantReady(at);
      if(queueGrantReady!=fresh){queueGrantReady=fresh;if(!fresh)warmStatus="Refreshing secure instant capture…";if(!queuePending&&!busy)showTab();}
      if(selectedIntent.isEmpty()||!foreground||busy||queuePending||managementOpen||matchVisible||payrollSession==null||warmingChallenge||at<nextWarmAt||at<cooldownUntil)return;
      if(!ready()||!linked())return;
      warmingChallenge=true;
      final PayrollApi.Session session=payrollSession;final long epoch=warmEpoch;final String intent=selectedIntent;
      warmingSession=session;warmingEpoch=epoch;
      FutureTask<PreparedChallenge> task=new FutureTask<>(()->requestAutomaticChallenge(session,at,true,intent));
      warmingFuture=task;
      challengeWorker.execute(()->{
        task.run();
        PreparedChallenge result=null;String reason="Secure capture unavailable • retrying";String code="NETWORK_ERROR";
        try{
          result=task.get();
          code=result.grant.isEmpty()?"MISSING_GRANT":"RECEIVED";
          if(result.grant.isEmpty())reason="Payroll did not issue instant authorization • retrying";
        }catch(Exception ignored){
          Throwable cause=ignored instanceof ExecutionException?ignored.getCause():ignored;
          if(cause instanceof PayrollApi.Failure){
            PayrollApi.Failure f=(PayrollApi.Failure)cause;code="HTTP_"+f.code;
            reason=f.code==409?f.getMessage():f.code==401||f.code==403?"Secure capture denied • check administrator registration":"Payroll connection unavailable • retrying";
          }
        }
        final PreparedChallenge candidate=result;final String message=reason,diagnostic=code;
        final long duration=android.os.SystemClock.elapsedRealtime()-at;
        runOnUiThread(()->{
          warmingChallenge=false;
          if(warmingFuture==task){warmingFuture=null;warmingSession=null;}
          if(!isDestroyed()&&foreground&&!busy&&!managementOpen&&!matchVisible&&epoch==warmEpoch&&session==payrollSession){
            // Do not replace a still-ready grant with a legacy/malformed response.
            if(candidate!=null&&!candidate.grant.isEmpty()&&QueuedPunchProtocol.readyForPrompt(candidate.grant,candidate.serverAt,candidate.requestedAt,candidate.receivedAt,
              android.os.SystemClock.elapsedRealtime(),candidate.day,now().toLocalDate().toString()))preparedChallenge=candidate;
            boolean usable=instantReady(android.os.SystemClock.elapsedRealtime());
            queueGrantReady=usable;warmStatus=usable?"Instant capture ready • auto sync":message;
            nextWarmAt=android.os.SystemClock.elapsedRealtime()+(usable?QueuedPunchProtocol.PREFETCH_REFRESH_MS:QueuedPunchProtocol.PREFETCH_RETRY_MS);
            android.util.Log.i("HasaniPunchLatency","queue_grant_state="+(usable?"READY":diagnostic)+" grant_request_ms="+duration);
            if(!queuePending)showTab();
          }
        });
      });
    }
    private void startSmartScan(){startSmartScan(null);}
    private void startSmartScan(String ignored){
      if(busy||queuePending||payrollSession==null||!ready()||!linked())return;
      final long at=android.os.SystemClock.elapsedRealtime();
      if(!instantReady(at)){showTab();return;}
      final PreparedChallenge warmed=preparedChallenge;
      handler.removeCallbacks(returnToClock);handler.removeCallbacks(deferredRefresh);
      payrollEpoch++;payrollBusy=false;
      clearMatch();smartFlow=true;actionSelected=true;managementOpen=false;
      final PayrollApi.Session session=payrollSession;final long token=++generation;
      invalidatePreparedChallenge();
      busy=true;feedback.setText("Scan your fingerprint");refresh();
      // A completed, preloaded grant only. No Future.get or network fallback.
      showLiveBiometric(token,session,null,at,true,warmed);
    }
    private void startOnlineScan(){
      if(onlineFallback.getVisibility()!=View.VISIBLE||busy||queuePending||payrollSession==null||!ready()||!linked()||QueuedPunchProtocol.cooldownSeconds(cooldownUntil,android.os.SystemClock.elapsedRealtime())>0)return;
      final long at=android.os.SystemClock.elapsedRealtime();
      handler.removeCallbacks(returnToClock);handler.removeCallbacks(deferredRefresh);
      payrollEpoch++;payrollBusy=false;clearMatch();smartFlow=true;actionSelected=true;managementOpen=false;
      final PayrollApi.Session session=payrollSession;final long token=++generation;
      Future<PreparedChallenge> challenge;
      if(warmingFuture!=null&&warmingEpoch==warmEpoch&&warmingSession==session)challenge=warmingFuture;
      else challenge=challengeWorker.submit(()->requestAutomaticChallenge(session,at,false,""));
      invalidatePreparedChallenge();busy=true;feedback.setText("Online payroll save • scan your fingerprint");refresh();
      android.util.Log.i("HasaniPunchLatency","capture_path=EXPLICIT_ONLINE");
      showLiveBiometric(token,session,challenge,at,true,null);
    }
    private void persistInstant(long token,PayrollApi.Session session,PreparedChallenge prepared,Signature sig,long verifiedAt){
      try{
        if(prepared.session!=session||!queueEncryptionReady||!prepared.queueUsable(verifiedAt)||
          !TerminalPresentation.preparedChallengeUsable(prepared.requestedAt,verifiedAt,prepared.day,now().toLocalDate().toString()))
          throw new SecurityException("Capture authorization expired; wait for ready and scan again.");
        final long captureMs=QueuedPunchProtocol.captureMillis(prepared.serverAt,prepared.receivedAt,verifiedAt,prepared.day);
        sig.update(QueuedPunchProtocol.payload(prepared.grant,captureMs));
        String proof=android.util.Base64.encodeToString(sig.sign(),android.util.Base64.NO_WRAP);
        PendingPunchStore.Entry entry=new PendingPunchStore.Entry(prepared.grant,prepared.grantId,proof,
          QueuedPunchProtocol.tokenFingerprint(session.token),prepared.day,prepared.action,captureMs,false);
        queueStore.save(entry);
        android.util.Log.i("HasaniPunchLatency","verified_to_durable_queue_ms="+(android.os.SystemClock.elapsedRealtime()-verifiedAt));
        runOnUiThread(()->{
          if(isDestroyed())return;
          queuePending=queueStore.hasPending();queueMessage=QueuedPunchProtocol.reviewAction(entry.action)?"Saved on device • admin review sync pending":"Saved on device • payroll sync pending";
          if(!active(token)){refresh();return;}
          if(foreground&&payrollSession==session){displayPending(entry,session);showBreakBalance(entry.action,entry.time,prepared.breakSnapshot);showDepartureNet(entry.action,entry.time,prepared.departureSnapshot);}
          if(speechReady&&speech!=null)speech.speak(UltraReceipt.voice(entry.action,false),android.speech.tts.TextToSpeech.QUEUE_FLUSH,null,"attendance-"+token);
          finishAttempt(token,"PENDING LOCAL • "+entry.action+" • "+entry.time+" MYT");
          // The first upload starts only after durable save/UI confirmation.
          // The existing ten-second ticker handles subsequent retry attempts.
          syncPendingPunch();
        });
      }catch(Exception e){
        android.util.Log.w("HasaniPunchLatency","capture_path=LOCAL_NOT_CONFIRMED");
        runOnUiThread(()->{
          if(!active(token))return;
          queuePending=queueStore.hasPending();
          if(queuePending)queueMessage="Pending capture requires verification";
          finishAttempt(token,queuePending?"Local capture requires review. No online save attempted.":"Local capture not confirmed. Wait for ready and scan again.");
        });
      }
    }
    private void requestLivePunch(String action){requestLivePunch(action,false);}
    private void requestLivePunch(String action,boolean smart){
      if(busy||queuePending||payrollSession==null||!ready()||!linked()||(!smart&&!allowed(action)))return;
      invalidatePreparedChallenge();
      final PayrollApi.Session session=payrollSession;final long token=++generation;
      busy=true;refresh();feedback.setText("Requesting live payroll challenge…");
      payrollWorker.execute(()->{try{
        JSONObject body=new JSONObject().put("action",action).put("smart",smart);
        JSONObject response=PayrollApi.https("/api/attendance-pilot/device/challenge",session.token,body);
        String challenge=response.optString("challenge"),day=response.optString("date");
        if(!response.optBoolean("ok")||challenge.isEmpty()||!day.equals(now().toLocalDate().toString()))throw new SecurityException("Invalid pilot challenge");
        runOnUiThread(()->{if(active(token)&&foreground)showLiveBiometric(token,session,action,challenge,day,response.optJSONObject("breakReturnSnapshot"),response.optJSONObject("departureSnapshot"));else if(active(token))finishAttempt(token,"Live verification cancelled. Nothing submitted.");});
      }catch(Exception e){runOnUiThread(()->finishAttempt(token,"Live punch not permitted: "+pilotError(e)+". No local punch saved. Refresh payroll."));}});
    }
    private void showLiveBiometric(long token,PayrollApi.Session session,String action,String challenge,String day,JSONObject snapshot,JSONObject departure){
      long at=android.os.SystemClock.elapsedRealtime();
      showLiveBiometric(token,session,CompletableFuture.completedFuture(new PreparedChallenge(session,action,challenge,day,at,0,0,"","",snapshot,departure)),at,false,null);
    }
    private void showLiveBiometric(long token,PayrollApi.Session session,Future<PreparedChallenge> future,long tappedAt,boolean automatic,PreparedChallenge instant){
      try{
        cancellation=new CancellationSignal();
        BiometricPrompt.Builder builder=new BiometricPrompt.Builder(this).setTitle("Scan fingerprint").setSubtitle("Smart Attendance").setDescription("Verify to record your attendance.").setNegativeButton("Cancel",getMainExecutor(),(d,w)->finishAttempt(token,"Cancelled. No punch submitted."));
        if(Build.VERSION.SDK_INT>=30)builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        builder.build().authenticate(new BiometricPrompt.CryptoObject(signature()),cancellation,getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
          public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r){
            if(!active(token))return;
            try{
              if(Build.VERSION.SDK_INT>=30&&r.getAuthenticationType()!=BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC)throw new SecurityException();
              final Signature sig=r.getCryptoObject().getSignature();
              if(sig==null)throw new SecurityException();
              final long verifiedAt=android.os.SystemClock.elapsedRealtime();
              feedback.setText(instant!=null?"Fingerprint verified • saving on device…":"Fingerprint verified • waiting for online payroll…");
              if(instant!=null){
                captureWorker.execute(()->persistInstant(token,session,instant,sig,verifiedAt));
                return;
              }
              payrollWorker.execute(()->{try{
                PreparedChallenge prepared;
                try{prepared=future.get(25,TimeUnit.SECONDS);}catch(ExecutionException e){if(e.getCause() instanceof Exception)throw (Exception)e.getCause();throw e;}
                if(prepared.session!=session||!TerminalPresentation.preparedChallengeUsable(prepared.requestedAt,android.os.SystemClock.elapsedRealtime(),prepared.day,now().toLocalDate().toString()))throw new SecurityException("Challenge expired; scan again.");
                if(QueuedPunchProtocol.reviewAction(prepared.action)){
                  persistInstant(token,session,prepared,sig,verifiedAt);
                  return;
                }
                final String action=prepared.action,day=prepared.day;
                // Only an explicitly selected online flow reaches this branch.
                sig.update(prepared.challenge.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                String proof=android.util.Base64.encodeToString(sig.sign(),android.util.Base64.NO_WRAP);
                JSONObject result=PayrollApi.https("/api/attendance-pilot/device/punch",session.token,new JSONObject().put("challenge",prepared.challenge).put("signature",proof).put("fastAck",automatic));
                String t=result.optString("time");
                if(!result.optBoolean("ok")||!EMPLOYEE.equals(result.optString("employeeId"))||!action.equals(result.optString("action"))||!day.equals(result.optString("date"))||"—".equals(TerminalPresentation.recordedClock(t)))throw new SecurityException("Invalid confirmation");
                android.util.Log.i("HasaniPunchLatency","verified_to_confirmed_ms="+(android.os.SystemClock.elapsedRealtime()-verifiedAt));
                JSONObject profile=result.optJSONObject("profile");
                String ticket=result.optString("profileTicket","");
                runOnUiThread(()->{
                  if(!active(token))return;
                  acceptInsights(result.optJSONObject("insights"));
                  if(foreground&&payrollSession==session){
                    boolean cached=profileFresh(session);
                    displayMatch(cached?cachedProfile:profile,cached?cachedPhoto:null,action,t);animateReceiptConfirmation();showBreakBalance(action,t,prepared.breakSnapshot);showDepartureNet(action,t,prepared.departureSnapshot);
                    if((!cached||cachedPhoto==null)&&(!ticket.isEmpty()||(profile!=null&&!profile.isNull("photo"))))photoNotice.setText("Loading payroll photo…");
                  }
                  if(speechReady&&speech!=null)speech.speak(UltraReceipt.voice(action,true),android.speech.tts.TextToSpeech.QUEUE_FLUSH,null,"attendance-"+token);
                  try{if(liveRow==null&&"MAIN IN".equals(action)){liveRow=new JSONObject();liveDate=LocalDate.parse(day);}liveCanCreate=false;if(liveRow!=null)liveRow.put(LIVE_FIELDS[Integer.numberOfTrailingZeros(PunchRules.bit(action))],t);}catch(Exception ignored){}
                  finishAttempt(token,"LIVE SAVED • "+action+" • "+t+" MYT • Payroll confirmed.");
                  handler.removeCallbacks(deferredRefresh);handler.postDelayed(deferredRefresh,10000);
                  if(foreground&&payrollSession==session&&matchVisible)loadMatchPhoto(token,session,profile,ticket,day,action,t);
                });
              }catch(Exception e){runOnUiThread(()->{if(!active(token))return;liveRow=null;liveCanCreate=false;queuePending=queueStore.hasPending();if(queuePending)queueMessage="Pending capture requires verification";finishAttempt(token,"Save not confirmed: "+pilotError(e)+". Check pending attendance before retry.");loadPayroll();});}});
            }catch(Exception e){finishAttempt(token,"Biometric verification failed. No punch submitted.");}
          }
          public void onAuthenticationFailed(){if(active(token))feedback.setText("Not recognized. Try again.");}
          public void onAuthenticationError(int code,CharSequence msg){finishAttempt(token,"Not verified. No punch submitted.");}
        });
        android.util.Log.i("HasaniPunchLatency","tap_to_prompt_requested_ms="+(android.os.SystemClock.elapsedRealtime()-tappedAt));
      }catch(Exception e){finishAttempt(token,"Biometric key unavailable. No punch submitted.");}
    }
    // In-memory, session/day/expiry scoped; never block the biometric or queue worker.
    private void clearProfileCache(){
      cachedProfile=null;cachedPhoto=null;cachedProfileSession=null;cachedProfileDay="";
      profileCachedAt=0;nextProfileAt=0;profileEpoch++;
    }
    private boolean profileFresh(PayrollApi.Session session){
      long at=android.os.SystemClock.elapsedRealtime();
      return session!=null&&session==payrollSession&&session==cachedProfileSession&&cachedProfile!=null&&
        cachedProfileDay.equals(now().toLocalDate().toString())&&at>=profileCachedAt&&at-profileCachedAt<PROFILE_TTL_MS&&
        prefs.getLong("device_expires_v19",0)>System.currentTimeMillis();
    }
    private void rememberProfile(PayrollApi.Session session,String day,JSONObject profile,android.graphics.Bitmap bitmap){
      // Keep decoded pixels and only the display name; discard the encoded image.
      JSONObject identity=new JSONObject();
      try{identity.put("name",profile.optString("name",EMPLOYEE));}catch(Exception ignored){return;}
      cachedProfile=identity;cachedPhoto=bitmap;cachedProfileSession=session;cachedProfileDay=day;
      profileCachedAt=android.os.SystemClock.elapsedRealtime();
      nextProfileAt=profileCachedAt+PROFILE_REFRESH_MS;
    }
    private void warmProfile(){
      long at=android.os.SystemClock.elapsedRealtime();
      if(cachedProfile!=null&&!profileFresh(payrollSession))clearProfileCache();
      final PreparedChallenge c=preparedChallenge;
      if(!foreground||busy||managementOpen||matchVisible||profileLoading||at<nextProfileAt||!instantReady(at)||c==null)return;
      final PayrollApi.Session session=c.session;final long epoch=profileEpoch;
      profileLoading=true;
      profileWorker.execute(()->{
        JSONObject profile=null;android.graphics.Bitmap bitmap=null;boolean denied=false;
        try{
          JSONObject result=PayrollApi.https("/api/attendance-pilot/device/profile-preload",session.token,new JSONObject().put("grant",c.grant));
          if(!result.optBoolean("ok")||!EMPLOYEE.equals(result.optString("employeeId"))||!c.day.equals(result.optString("date")))throw new SecurityException("Invalid preloaded profile.");
          profile=result.optJSONObject("profile");
          bitmap=decodePhoto(profile);
        }catch(PayrollApi.Failure failure){denied=failure.code==401||failure.code==403;}
         catch(Exception ignored){}
        final JSONObject received=profile;final android.graphics.Bitmap photo=bitmap;final boolean rejected=denied;
        runOnUiThread(()->{
          profileLoading=false;
          if(isDestroyed()||!foreground||epoch!=profileEpoch||payrollSession!=session||!c.day.equals(now().toLocalDate().toString()))return;
          if(rejected){clearProfileCache();nextProfileAt=android.os.SystemClock.elapsedRealtime()+15000;return;}
          if(received==null){nextProfileAt=android.os.SystemClock.elapsedRealtime()+15000;return;}
          rememberProfile(session,c.day,received,photo);
          android.util.Log.i("HasaniPunchLatency","profile_preload_state="+(photo!=null?"READY":"NO_PAYROLL_PHOTO"));
          // If the first fingerprint finished while preload ran, update just the
          // verified identity, without changing the pending/committed status.
          if(matchVisible&&!pendingMatchId.isEmpty()&&!busy&&profileFresh(session)){
            matchName.setText(cachedProfile.optString("name",EMPLOYEE));
            matchPhoto.setImageBitmap(cachedPhoto);matchPhoto.setVisibility(cachedPhoto==null?View.GONE:View.VISIBLE);
            if(matchPhotoFrame!=null)matchPhotoFrame.setVisibility(cachedPhoto==null?View.GONE:View.VISIBLE);
            photoNotice.setText("Payroll photo unavailable");photoNotice.setVisibility(cachedPhoto==null?View.VISIBLE:View.GONE);
          }
        });
      });
    }
    private void loadMatchPhoto(long token,PayrollApi.Session session,JSONObject initial,String ticket,String day,String action,String stamp){
      if(profileFresh(session)&&cachedPhoto!=null)return;
      final long epoch=profileEpoch;
      profileWorker.execute(()->{
        JSONObject profile=initial;
        try{
          if(!ticket.isEmpty()){
            JSONObject result=PayrollApi.https("/api/attendance-pilot/device/punch-profile",session.token,new JSONObject().put("profileTicket",ticket));
            if(!result.optBoolean("ok")||!EMPLOYEE.equals(result.optString("employeeId"))||!day.equals(result.optString("date"))||!action.equals(result.optString("action"))||!stamp.equals(result.optString("time")))throw new SecurityException("Invalid profile receipt");
            profile=result.optJSONObject("profile");
          }
        }catch(Exception ignored){}
        final JSONObject confirmedProfile=profile;
        final android.graphics.Bitmap bitmap=decodePhoto(profile);
        runOnUiThread(()->{
          if(isDestroyed()||!foreground||payrollSession!=session||epoch!=profileEpoch||!day.equals(now().toLocalDate().toString()))return;
          if(confirmedProfile!=null&&(bitmap!=null||!profileFresh(session)))rememberProfile(session,day,confirmedProfile,bitmap);
          if(!matchVisible||busy||generation!=token||!pendingMatchId.isEmpty())return;
          displayMatch(profileFresh(session)?cachedProfile:confirmedProfile,profileFresh(session)?cachedPhoto:bitmap,action,stamp);
        });
      });
    }
    private void displayPending(PendingPunchStore.Entry entry,PayrollApi.Session session){
      final boolean cached=profileFresh(session)&&entry.day.equals(cachedProfileDay);
      renderMatchIdentity(cached?cachedProfile:null,cached?cachedPhoto:null,entry.action,entry.time);
      pendingMatchId=entry.id;
      if(matchSymbol!=null){matchSymbol.setText("…");matchSymbol.setTextColor(AMBER);matchSymbol.setBackground(SapphireTerminalArt.waiting(getResources().getDisplayMetrics().density));}
      matchHeadline.setText(UltraReceipt.greeting(entry.action));matchSaveStatus.setText(QueuedPunchProtocol.reviewAction(entry.action)?"Administrator review required":"Punch captured");matchSaveStatus.setTextColor(AMBER);
      if(!cached||cachedPhoto==null)photoNotice.setText("Photo unavailable");
    }
    private void syncPendingPunch(){
      if(queueStore==null||queueSyncBusy||busy)return;
      queuePending=queueStore.hasPending();
      if(!queuePending)return;
      final PayrollApi.Session session=payrollSession;
      if(session==null){queueMessage="Pending attendance • administrator registration required";showTab();return;}
      queueSyncBusy=true;updatePayrollControls();
      queueWorker.execute(()->{
        PendingPunchStore.Entry entry=null;
        try{
          entry=queueStore.read();if(entry==null){runOnUiThread(()->finishQueueSync("Queue empty",null,null,null));return;}
          if(entry.review||!entry.tokenHash.equals(QueuedPunchProtocol.tokenFingerprint(session.token))){
            queueStore.markReview(entry);
            runOnUiThread(()->finishQueueSync("Pending attendance • administrator review required",null,null,null));return;
          }
          JSONObject receipt=PayrollApi.https("/api/attendance-pilot/device/queued-punch",session.token,entry.proof());
          if(!entry.matches(receipt))throw new SecurityException("Pending receipt mismatch");
          queueStore.clearConfirmed(entry,receipt);
          final PendingPunchStore.Entry confirmed=entry;
          runOnUiThread(()->finishQueueSync("COMMITTED".equals(receipt.optString("outcome"))?"Last punch synchronized to payroll":"PENDING_REVIEW".equals(receipt.optString("outcome"))?"Punch saved for administrator review • not posted to payroll":"Pending punch reviewed by administrator",confirmed,receipt,session));
        }catch(Exception e){
          String message="Attendance pending • retry automatically";
          if(entry!=null&&e instanceof PayrollApi.Failure&&QueuedPunchProtocol.needsReview(((PayrollApi.Failure)e).code)){
            try{queueStore.markReview(entry);message="Pending attendance • administrator review required";}catch(Exception ignored){message="Pending storage requires review";}
          }else if(entry==null||e instanceof SecurityException){message="Pending attendance • verification required";}
          final String status=message;
          runOnUiThread(()->finishQueueSync(status,null,null,null));
        }
      });
    }
    private void finishQueueSync(String message,PendingPunchStore.Entry entry,JSONObject receipt,PayrollApi.Session session){
      if(isDestroyed())return;
      queueSyncBusy=false;queuePending=queueStore.hasPending();queueMessage=message;
      if(entry!=null&&receipt!=null&&QueuedPunchProtocol.reviewAction(entry.action)&&payrollSession==session&&matchVisible&&entry.id.equals(pendingMatchId)){
        pendingMatchId="";
        boolean cached=profileFresh(session)&&entry.day.equals(cachedProfileDay);
        renderMatchIdentity(cached?cachedProfile:receipt.optJSONObject("profile"),cached?cachedPhoto:null,entry.action,entry.time);
        if(matchSymbol!=null){matchSymbol.setText("!");matchSymbol.setTextColor(AMBER);matchSymbol.setBackground(SapphireTerminalArt.waiting(getResources().getDisplayMetrics().density));}
        matchHeadline.setText("ADMIN REVIEW REQUIRED");
        matchSaveStatus.setText("PENDING_REVIEW".equals(receipt.optString("outcome"))?"Saved for administrator review • Not posted to payroll":"Administrator reviewed • Check payroll separately");
        matchSaveStatus.setTextColor(AMBER);
      }
      if(entry!=null&&receipt!=null&&"COMMITTED".equals(receipt.optString("outcome"))&&payrollSession==session){
        if(matchVisible&&entry.id.equals(pendingMatchId)){
          pendingMatchId="";boolean cached=profileFresh(session)&&entry.day.equals(cachedProfileDay);displayMatch(cached?cachedProfile:receipt.optJSONObject("profile"),cached?cachedPhoto:null,entry.action,entry.time);animateReceiptConfirmation();
        }
        // Never fabricate a local payroll row; refresh the committed record
        // separately. Preloaded identity never confirms a payroll write.
        confirmedStatus=false;liveRow=null;liveCanCreate=false;
        if(foreground&&!busy)loadPayroll();
        if(foreground)loadMatchPhoto(matchVisible&&pendingMatchId.isEmpty()?generation:-1,session,receipt.optJSONObject("profile"),receipt.optString("profileTicket",""),entry.day,entry.action,entry.time);
      }
      refresh();
    }
    private boolean active(long t){return busy&&t==generation&&!isDestroyed();}
    private void finishAttempt(long t,String message){
      if(!active(t))return;busy=false;cancellation=null;invalidatePreparedChallenge();
      long at=android.os.SystemClock.elapsedRealtime();
      if(message.startsWith("LIVE SAVED")||message.startsWith("PENDING LOCAL")){cooldownUntil=at+QueuedPunchProtocol.POST_PUNCH_PREFETCH_MS;selectedIntent="";}
      nextWarmAt=Math.max(at,cooldownUntil);feedback.setText(message);refresh();
      if(actionSelected&&(message.startsWith("LIVE SAVED")||message.startsWith("LOCAL SAVED")||message.startsWith("PENDING LOCAL"))){
        handler.removeCallbacks(returnToClock);if(balanceDrawListener==null&&balanceVisibleUntil==0)handler.postDelayed(returnToClock,3000);
      }
    }
    private boolean save(String a,ZonedDateTime stamp){
      LocalDate d=stamp.toLocalDate();int m=mask(d);
      if(!PunchRules.allowedLocal(a,m,stamp.toLocalTime()))return false;
      String line=stamp.format(DATE_FORMAT)+"  •  "+EMPLOYEE+"  •  "+a;
      String old=prefs.getString("history","");
      String history=line+(old.isEmpty()?"":"\n"+old);
      return prefs.edit().putInt(dayKey(d),m|PunchRules.bit(a))
        .putString(dayKey(d)+"_"+a,stamp.format(DateTimeFormatter.ofPattern("HH:mm:ss",Locale.ENGLISH)))
        .putString("history",history).commit();
    }
    @Override public void onResume(){super.onResume();foreground=true;queuePending=queueStore.hasPending();if(!queuePending&&queueMessage.startsWith("Pending"))queueMessage="";handler.removeCallbacks(ticker);handler.post(ticker);refresh();restoreDevice();if(queuePending)syncPendingPunch();}
    @Override public void onPause(){foreground=false;clearProfileCache();invalidatePreparedChallenge();setSensorPulse(false);nextWarmAt=0;handler.removeCallbacks(ticker);clearMatch();if(matchCard!=null)matchCard.setVisibility(View.GONE);super.onPause();}
    @Override public void onDestroy(){cancelBalanceDraw();handler.removeCallbacks(hideBreakBalance);setSensorPulse(false);payrollEpoch++;payrollSession=null;payrollWorker.shutdownNow();statusWorker.shutdownNow();challengeWorker.shutdownNow();profileWorker.shutdownNow();queueWorker.shutdownNow();telemetryWorker.shutdownNow();captureWorker.shutdown();handler.removeCallbacks(queueTicker);invalidatePreparedChallenge();handler.removeCallbacks(deferredRefresh);generation++;busy=false;if(cancellation!=null)cancellation.cancel();handler.removeCallbacks(ticker);handler.removeCallbacks(returnToClock);if(speech!=null)speech.shutdown();super.onDestroy();}
}




