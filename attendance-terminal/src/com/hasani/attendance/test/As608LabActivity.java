package com.hasani.attendance.test;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.*;
import java.io.IOException;
import java.util.ArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Administrator-launched, isolated AS608 hardware acceptance lab.
 * No network, payroll credentials, production employee IDs, image extraction,
 * template transfer, punch queue or live attendance writes. */
public final class As608LabActivity extends Activity {
    private static final int BG=0xff09182a,PANEL=0xff13293f,GOLD=0xffedcb87,INK=0xffebf5ff,MUTED=0xffa5bcd2;
    private static final String PERMISSION="com.hasani.attendance.test.AS608_USB_PERMISSION";
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final As608LabIdentity identity=new As608LabIdentity();
    private LinearLayout root;
    private TextView status,summary;
    private Button connect,enroll,identify;
    private Spinner label;
    private UsbManager manager;
    private As608Protocol.Parameters info;
    private String readerName="";
    private volatile long generation=0;
    private volatile boolean active,busy;
    private boolean receiverRegistered;
    private final BroadcastReceiver receiver=new BroadcastReceiver(){
        @Override public void onReceive(Context context,Intent intent){
            if(UsbManager.ACTION_USB_DEVICE_DETACHED.equals(intent.getAction())){
                UsbDevice d=Build.VERSION.SDK_INT>=33?intent.getParcelableExtra(UsbManager.EXTRA_DEVICE,UsbDevice.class):intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                if(d!=null&&d.getDeviceName().equals(readerName)){
                    generation++;identity.clear();info=null;readerName="";status.setText("Reader disconnected. Recheck hardware. Test labels cleared.");update();
                }
            }else if(PERMISSION.equals(intent.getAction())){
                // Do not trust result extras as authorization; recheck the live
                // UsbManager permission on the next manual probe.
                if(!busy)status.setText("USB permission request returned. Tap Check AS608 connection.");
            }
        }
    };
    private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
    private TextView text(String s,int size,int color,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextColor(color);t.setTextSize(size);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
    private void add(View view,int gap){LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(gap);root.addView(view,lp);}
    private Button button(String s,Runnable action){Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextColor(GOLD);b.setTextSize(15);b.setMinimumHeight(dp(52));GradientDrawable g=new GradientDrawable();g.setColor(PANEL);g.setCornerRadius(dp(10));g.setStroke(dp(1),GOLD);b.setBackground(g);add(b,10);b.setOnClickListener(v->action.run());return b;}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE|WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        manager=(UsbManager)getSystemService(USB_SERVICE);
        ScrollView scroll=new ScrollView(this);scroll.setBackgroundColor(BG);scroll.setFillViewport(true);
        LinearLayout outer=new LinearLayout(this);outer.setGravity(Gravity.CENTER_HORIZONTAL);outer.setPadding(dp(20),dp(24),dp(20),dp(24));scroll.addView(outer);
        if(Build.VERSION.SDK_INT>=35)outer.setOnApplyWindowInsetsListener((v,w)->{android.graphics.Insets x=w.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout());v.setPadding(dp(20)+x.left,dp(24)+x.top,dp(20)+x.right,dp(24)+x.bottom);return w;});
        root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);outer.addView(root,new LinearLayout.LayoutParams(Math.max(dp(180),Math.min(dp(640),getResources().getDisplayMetrics().widthPixels-dp(40))),-2));
        add(text("HASANI • AS608 READER LAB",23,GOLD,true),6);
        add(text("V6.5 • Hardware test only. Do not use production employee fingerprints. Use one supervised test reader and consenting test volunteers. No payroll writes.",14,MUTED,false),10);
        connect=button("Check AS608 connection",this::probe);
        summary=text("Reader not checked.",16,INK,true);add(summary,12);
        add(text("Synthetic enrollment label",15,GOLD,true),12);
        label=new Spinner(this);
        ArrayAdapter<String> labels=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,As608LabIdentity.LABELS);
        labels.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);label.setAdapter(labels);add(label,5);
        enroll=button("Enroll test thumb • two impressions",this::confirmEnrollment);
        identify=button("Identify test thumb • 1:N",this::identify);
        status=text("Connect the AS608 through an approved CP2102 adapter, verified power supply and USB OTG.",15,INK,false);add(status,14);
        add(text("Test templates remain on the sensor. Screen labels are session-only. Occupied slots cannot be overwritten. No real employee mapping or payroll synchronization is enabled.",13,MUTED,false),12);
        button("Return to administrator setup",this::finish);
        setContentView(scroll);update();
        try{
            IntentFilter f=new IntentFilter(PERMISSION);f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
            if(Build.VERSION.SDK_INT>=33)registerReceiver(receiver,f,Context.RECEIVER_NOT_EXPORTED);else registerReceiver(receiver,f);
            receiverRegistered=true;
        }catch(RuntimeException e){status.setText("USB notification unavailable. Recheck manually after connection changes.");}
    }
    private void update(){
        if(connect==null)return;
        connect.setEnabled(active&&!busy);
        enroll.setEnabled(active&&!busy&&info!=null&&info.capacity>=4);
        identify.setEnabled(active&&!busy&&info!=null);
        label.setEnabled(active&&!busy&&info!=null);
    }
    private UsbDevice singleAdapter()throws IOException{
        if(manager==null||!getPackageManager().hasSystemFeature(android.content.pm.PackageManager.FEATURE_USB_HOST))throw new IOException("This device does not support USB host.");
        ArrayList<UsbDevice> matches=new ArrayList<>();
        for(UsbDevice d:manager.getDeviceList().values())if(As608Cp2102.supported(d))matches.add(d);
        if(matches.size()!=1)throw new IOException(matches.isEmpty()?"No supported CP2102 (10C4:EA60) adapter detected.":"Disconnect extra CP2102 adapters before testing.");
        return matches.get(0);
    }
    private UsbDevice prepare(boolean requestPermission){
        try{
            UsbDevice d=singleAdapter();
            if(!manager.hasPermission(d)){
                if(!requestPermission)throw new IOException("USB permission missing. Check connection again.");
                Intent intent=new Intent(PERMISSION).setPackage(getPackageName());
                manager.requestPermission(d,PendingIntent.getBroadcast(this,0,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));
                status.setText("Approve the Android USB permission, then tap Check AS608 connection.");return null;
            }
            return d;
        }catch(Exception e){status.setText(e instanceof IOException?e.getMessage():"USB adapter unavailable.");return null;}
    }
    private boolean valid(long g){return active&&!isFinishing()&&generation==g;}
    private void progress(long g,String message){runOnUiThread(()->{if(valid(g))status.setText(message);});}
    private interface Work{void run(UsbDevice d,As608Protocol reader,long g)throws Exception;}
    private void operation(UsbDevice d,Work job){
        if(!active||busy)return;busy=true;long g=++generation;update();
        worker.execute(()->{
            try(As608Cp2102 serial=As608Cp2102.open(manager,d)){
                As608Protocol reader=new As608Protocol(serial,()->active&&generation==g);
                job.run(d,reader,g);
            }catch(Exception e){
                final String msg=e instanceof IOException?e.getMessage():"Reader communication failed. Recheck connection.";
                runOnUiThread(()->{if(valid(g)){info=null;identity.clear();readerName="";summary.setText("Reader verification required.");status.setText(msg);}});
            }finally{runOnUiThread(()->{busy=false;update();});}
        });
    }
    private void probe(){
        UsbDevice d=prepare(true);if(d==null)return;
        // Every explicit re-probe clears synthetic identity bindings, not sensor templates.
        identity.clear();info=null;readerName=d.getDeviceName();summary.setText("Reading sensor parameters…");
        operation(d,(device,reader,g)->{
            As608Protocol.Parameters p=reader.probe();int count=reader.templateCount(p);
            runOnUiThread(()->{if(valid(g)){
                info=p;summary.setText("AS608 protocol response verified\nCapacity: "+p.capacity+" • Stored: "+count+"\nSecurity level: "+p.security+" • Baud: "+p.baud);
                status.setText("Read-only probe complete. Physical identity security is not yet verified.");update();
            }});
        });
    }
    private UsbDevice sameReader(){
        UsbDevice d=prepare(false);
        if(d==null||!d.getDeviceName().equals(readerName)){identity.clear();info=null;summary.setText("Reader changed. Recheck hardware.");update();return null;}
        return d;
    }
    private void confirmEnrollment(){
        if(!active||busy||info==null)return;UsbDevice d=sameReader();if(d==null)return;
        final int test=label.getSelectedItemPosition(),slot=As608LabIdentity.slotFor(info.capacity,test);
        final int capacity=info.capacity;
        new AlertDialog.Builder(this).setTitle("Store one test fingerprint?")
            .setMessage(As608LabIdentity.LABELS[test]+" • sensor slot "+slot+"\nOnly a consenting test volunteer. The sensor retains this template after the app closes. No overwrite, real employee association or payroll write.")
            .setNegativeButton("Cancel",null).setPositiveButton("Continue test",(dialog,which)->{
                if(!active||busy||info==null||info.capacity!=capacity)return;
                UsbDevice selected=sameReader();if(selected==null)return;
                operation(selected,(device,reader,g)->{
                    As608Protocol.Parameters checked=reader.probe();if(checked.capacity!=capacity)throw new IOException("Reader capacity changed.");
                    reader.enrollEmptyTestSlot(checked,slot,msg->progress(g,msg));
                    runOnUiThread(()->{if(valid(g)){identity.verifiedEnrollment(capacity,test);status.setText(As608LabIdentity.LABELS[test]+"\nTest template stored in slot "+slot+". Now identify it.");}});
                });
            }).show();
    }
    private void identify(){
        if(!active||busy||info==null)return;UsbDevice d=sameReader();if(d==null)return;final int capacity=info.capacity;
        operation(d,(device,reader,g)->{
            As608Protocol.Parameters p=reader.probe();if(p.capacity!=capacity)throw new IOException("Reader capacity changed.");
            long started=SystemClock.elapsedRealtime();As608Protocol.Match match=reader.identify(p,msg->progress(g,msg));
            long elapsed=SystemClock.elapsedRealtime()-started;
            runOnUiThread(()->{if(valid(g)){
                if(match==null){status.setText("No matching fingerprint. No test capture.");return;}
                int test=identity.labelFor(match.slot);
                if(test<0){status.setText("Reader reports slot "+match.slot+" • score "+match.score+"\nUnmapped slot: no identity or test capture accepted.");return;}
                boolean accepted=identity.allowTestCapture(test,SystemClock.elapsedRealtime());
                status.setText(As608LabIdentity.LABELS[test]+"\nSlot "+match.slot+" • score "+match.score+"\n"+elapsed+" ms including finger placement\n"+(accepted?"TEST CAPTURE ONLY — next employee may scan.":"Same test employee: 30-second repeat guard.")+"\nNo payroll write.");
            }});
        });
    }
    @Override protected void onResume(){super.onResume();active=true;update();}
    @Override protected void onPause(){active=false;generation++;identity.clear();info=null;readerName="";if(summary!=null)summary.setText("Reader recheck required after returning.");if(status!=null)status.setText("Test session paused. Local labels cleared; sensor templates retained.");super.onPause();}
    @Override protected void onDestroy(){active=false;generation++;worker.shutdownNow();if(receiverRegistered)try{unregisterReceiver(receiver);}catch(RuntimeException ignored){}super.onDestroy();}
}
