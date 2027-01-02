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
 * Only explicitly provisioned private-lab TLS; no payroll credentials, production employee IDs, image extraction,
 * template transfer or live attendance writes. Separate encrypted journal contains synthetic labels only. */
public final class As608LabActivity extends Activity {
    private static final int BG=0xff09182a,PANEL=0xff13293f,GOLD=0xffedcb87,INK=0xffebf5ff,MUTED=0xffa5bcd2;
    private static final String PERMISSION="com.hasani.attendance.test.AS608_USB_PERMISSION";
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final As608LabIdentity identity=new As608LabIdentity();
    private LinearLayout root;
    private TextView status,summary,clock,diagnostics,enrollmentStatus,receipt;
    private final Runnable clearReceipt=()->{if(receipt!=null)receipt.setText("Ready for verified synthetic fingerprint");};
    private final Runnable tick=new Runnable(){public void run(){if(!active)return;clock.setText(new java.text.SimpleDateFormat("HH:mm:ss",java.util.Locale.US){{setTimeZone(java.util.TimeZone.getTimeZone("Asia/Kuala_Lumpur"));}}.format(new java.util.Date()));handler.postDelayed(this,1000);}};
    private Button connect,enroll,identify,auto,resetJournal,v90Enroll,v90Cancel;
    private boolean v90Running;
    private TextView journalStatus,readiness;
    private volatile boolean journalReady;
    private int boundTerminal,journalCount;
    private Button recoverButton;
    private EnterpriseLabQueueStore journal;
    private V90SyntheticJournal v90Journal;
    private V93SignedQueue signedJournal;
    private V100SyncWorker syncWorker;
    private TextView syncStatus;
    private boolean scannerDisconnected;
    private boolean v90Mode=true;
    private final android.os.Handler handler=new android.os.Handler(android.os.Looper.getMainLooper());
    private boolean autoScan;
    private final Runnable scanAgain=()->{if(autoScan&&this.active&&!this.busy&&this.info!=null)identify();};
    private Spinner label,employee;
    private V91DeviceProfile deviceProfile;
    private TextView deviceStatus;
    private Button assignDevice;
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
                    stopAuto();generation++;identity.clear();info=null;readerName="";scannerDisconnected=true;status.setText("Reader disconnected. Recheck hardware. Test labels cleared.");update();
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
        super.onCreate(state);journal=new EnterpriseLabQueueStore(this);v90Journal=new V90SyntheticJournal(this);signedJournal=new V93SignedQueue(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE|WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        manager=(UsbManager)getSystemService(USB_SERVICE);
        ScrollView scroll=new ScrollView(this);scroll.setBackgroundColor(BG);scroll.setFillViewport(true);
        LinearLayout outer=new LinearLayout(this);outer.setGravity(Gravity.CENTER_HORIZONTAL);outer.setPadding(dp(20),dp(24),dp(20),dp(24));scroll.addView(outer);
        if(Build.VERSION.SDK_INT>=35)outer.setOnApplyWindowInsetsListener((v,w)->{android.graphics.Insets x=w.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout());v.setPadding(dp(20)+x.left,dp(24)+x.top,dp(20)+x.right,dp(24)+x.bottom);return w;});
        root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);outer.addView(root,new LinearLayout.LayoutParams(Math.max(dp(180),Math.min(dp(640),getResources().getDisplayMetrics().widthPixels-dp(40))),-2));
        add(text("HASANI • EXECUTIVE ATTENDANCE LAB",23,GOLD,true),6);
        clock=text("--:--:--",48,INK,true);clock.setGravity(Gravity.CENTER);add(clock,18);
        add(text("MALAYSIA TIME • SYNTHETIC REHEARSAL",12,GOLD,true),4);
        receipt=text("Ready for verified synthetic fingerprint",24,GOLD,true);receipt.setGravity(Gravity.CENTER);add(receipt,18);
        diagnostics=text("Scanner: not verified",15,INK,true);add(diagnostics,16);
        enrollmentStatus=text("TEST-001 / TEST-002: not verified",14,MUTED,false);add(enrollmentStatus,8);
        add(text("V10.0 • Isolated enterprise rehearsal. Do not use production employee fingerprints. Use one supervised test reader and consenting test volunteers. No payroll writes.",14,MUTED,false),10);
        connect=button("Check AS608 connection",this::probe);
        summary=text("Reader not checked.",16,INK,true);add(summary,12);
        deviceProfile=new V91DeviceProfile(this);
        deviceStatus=text("Synthetic terminal profile",14,INK,true);add(deviceStatus,12);
        assignDevice=button("Assign synthetic terminal (01–12)",this::assignSyntheticDevice);
        refreshDeviceProfile();
        readiness=text("Checking encrypted journal…",15,GOLD,true);add(readiness,12);
        add(text("Enrollment scope: synthetic volunteers only",15,GOLD,true),12);
        add(text("Select synthetic employee for dual-thumb enrollment",14,INK,true),8);
        employee=new Spinner(this);
        ArrayAdapter<String> employees=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,new String[]{"TEST-001","TEST-002"});
        employees.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);employee.setAdapter(employees);add(employee,5);
        // Legacy single-thumb controls remain hidden and disabled.
        label=new Spinner(this);
        ArrayAdapter<String> labels=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,As608LabIdentity.LABELS);
        labels.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);label.setAdapter(labels);
        enroll=button("Legacy single-thumb enrollment disabled",()->{});enroll.setVisibility(View.GONE);
        identify=button("Identify one test thumb • 1:N",this::identify);
        v90Enroll=button("Enroll both synthetic thumbs",this::confirmV90);
        recoverButton=button("Recover selected synthetic pair",this::recoverPair);
        v90Cancel=button("Cancel enrollment",()->{if(v90Running){generation++;info=null;identity.clear();readerName="";status.setText("Cancelled. Templates may remain. Wait for reader operation to finish, then inspect inventory.");update();}});
        auto=button("Start automatic dual-thumb test",()->{if(autoScan){stopAuto();update();}else if(active&&!busy&&captureBlocker().isEmpty()){autoScan=true;update();identify();}});
        journalStatus=text("Encrypted synthetic journal • checking…",14,INK,true);add(journalStatus,10);
        resetJournal=button("Reset synthetic journal only",()->new AlertDialog.Builder(this).setTitle("Reset synthetic journal?").setMessage("Only synthetic V7 test events are removed. Stored sensor templates and production attendance are not changed.").setNegativeButton("Cancel",null).setPositiveButton("Reset",(d,w)->{if(active&&!busy&&!autoScan&&!v90Mode){busy=true;update();worker.execute(()->{try{journal.reset();runOnUiThread(()->showJournal(new EnterpriseLabQueueStore.Result("",new EnterpriseLabQueue())));}catch(Exception e){runOnUiThread(()->{if(active)journalStatus.setText("Lab reset not verified.");});}finally{runOnUiThread(()->{busy=false;update();});}});}}).show());
        resetJournal.setVisibility(View.GONE);
        button("Recheck encrypted journal",this::refreshJournal);
        syncStatus=text("HQ sync disabled • offline capture",14,GOLD,true);add(syncStatus,12);
        syncWorker=new V100SyncWorker(this,signedJournal,this::displaySync);
        button("HQ lab provisioning",this::showProvisioning);
        button("Disable HQ synchronization",()->syncWorker.setEnabled(false,this::displaySync));
        button("Resume provisioned HQ sync",()->syncWorker.setEnabled(true,this::displaySync));
        status=text("Connect the AS608 through an approved CP2102 adapter, verified power supply and USB OTG.",15,INK,false);add(status,14);
        add(text("Test templates remain on the sensor. Screen labels are session-only. Occupied slots cannot be overwritten. No real employee mapping or payroll synchronization is enabled. Isolated HQ synchronization requires explicit private-LAN provisioning.",13,MUTED,false),12);
        button("Close rehearsal lab",this::finish);
        setContentView(scroll);update();refreshJournal();
        try{
            IntentFilter f=new IntentFilter(PERMISSION);f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
            if(Build.VERSION.SDK_INT>=33)registerReceiver(receiver,f,Context.RECEIVER_NOT_EXPORTED);else registerReceiver(receiver,f);
            receiverRegistered=true;
        }catch(RuntimeException e){status.setText("USB notification unavailable. Recheck manually after connection changes.");}
    }
    private void displaySync(String message){runOnUiThread(()->{if(!isFinishing()&&!isDestroyed()&&syncStatus!=null)syncStatus.setText(message);});}
    private void showProvisioning(){
        if(!active||busy||autoScan||!journalReady)return;
        final int terminal=deviceProfile.terminal();
        if(!V95LabReadiness.assigned(terminal)){displaySync("Assign a synthetic terminal before provisioning");return;}
        worker.execute(()->{
            try{
                String key=new V92LabSigningKey().publicKey();
                runOnUiThread(()->{
                    if(!active||busy||autoScan||isFinishing()||deviceProfile.terminal()!=terminal)return;
                    LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(dp(16),dp(8),dp(16),dp(8));
                    TextView label=new TextView(this);label.setText("Terminal "+V100SyncPolicy.terminal(terminal)+" • Public signing key");
                    panel.addView(label);
                    EditText publicKey=new EditText(this);publicKey.setText(key);publicKey.setKeyListener(null);publicKey.setTextIsSelectable(true);panel.addView(publicKey);
                    Button copy=new Button(this);copy.setText("Copy public key");panel.addView(copy);
                    copy.setOnClickListener(v->{android.content.ClipboardManager cb=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);if(cb!=null)cb.setPrimaryClip(android.content.ClipData.newPlainText("Lab public key",key));});
                    EditText input=new EditText(this);input.setHint("Paste HQ provisioning JSON privately");input.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(4096)});panel.addView(input);
                    new AlertDialog.Builder(this).setTitle("Private lab HTTPS provisioning").setMessage("Use the local V10.0 HQ dashboard. Only synthetic events and status will be sent to its pinned private network address. No real payroll writes.").setView(panel).setNegativeButton("Cancel",null).setPositiveButton("Save and enable",(d,w)->{
                        if(active&&!busy&&!autoScan&&deviceProfile.terminal()==terminal){String json=input.getText().toString();input.setText("");syncWorker.provision(json,terminal,this::displaySync);}
                    }).show();
                });
            }catch(Exception e){displaySync("Lab public key unavailable");}
        });
    }
    private String captureBlocker(){
        int pairs=0;
        if(info!=null)for(int e=0;e<2;e++)if(V95LabReadiness.verifiedPair(identity,info.capacity,e))pairs++;
        int terminal=0;try{terminal=deviceProfile.terminal();}catch(RuntimeException ignored){}
        return V95LabReadiness.blocker(info!=null,journalReady,terminal,boundTerminal,journalCount,pairs);
    }
    private void refreshJournal(){
        if(busy||autoScan||isFinishing()||isDestroyed())return;
        journalReady=false;busy=true;update();
        worker.execute(()->{try{EnterpriseLabQueueStore.Result r=signedJournal.status();runOnUiThread(()->showJournal(r));}
            catch(Exception e){runOnUiThread(()->{if(!isDestroyed()){journalReady=false;journalStatus.setText("Lab journal unavailable; preserve data and recheck.");}});}
            finally{runOnUiThread(()->{busy=false;update();});}});
    }
    private void update(){
        if(connect==null)return;
        if(syncWorker!=null)syncWorker.state(deviceProfile.terminal(),info!=null?"VERIFIED":scannerDisconnected?"DISCONNECTED":"UNVERIFIED");
        if(assignDevice!=null)assignDevice.setEnabled(active&&!busy&&!autoScan&&journalReady&&(boundTerminal==0||deviceProfile.terminal()!=boundTerminal));
        String blocker=captureBlocker();
        readiness.setText(blocker.isEmpty()?"READY • supervised synthetic capture only":"NOT READY • "+blocker);
        diagnostics.setText(info!=null?"Scanner: protocol verified":busy?"Scanner: operation in progress":"Scanner: not verified");
        StringBuilder mappings=new StringBuilder("Session enrollment status");
        for(int i=0;i<4;i++){mappings.append("\n").append(As608LabIdentity.LABELS[i]).append(": ").append(info!=null&&info.capacity>=4&&identity.labelFor(As608LabIdentity.slotFor(info.capacity,i))==i?"Mapped":"Not verified");}
        enrollmentStatus.setText(mappings.toString());
        connect.setEnabled(active&&!busy&&!autoScan);
        enroll.setEnabled(false);
        identify.setEnabled(active&&!busy&&!autoScan&&blocker.isEmpty());
        label.setEnabled(active&&!busy&&!autoScan&&info!=null);
        employee.setEnabled(active&&!busy&&!autoScan&&info!=null);
        auto.setEnabled(active&&(autoScan||!busy&&blocker.isEmpty()));auto.setText(autoScan?"Stop automatic dual-thumb test":"Start automatic dual-thumb test");
        resetJournal.setEnabled(active&&!busy&&!autoScan&&!v90Mode);
        v90Enroll.setEnabled(active&&!busy&&!autoScan&&info!=null&&info.capacity>=4);
        v90Cancel.setEnabled(active&&busy&&v90Running);
        recoverButton.setEnabled(active&&!busy&&!autoScan&&info!=null&&info.capacity>=4);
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
                runOnUiThread(()->{if(valid(g)){stopAuto();info=null;identity.clear();readerName="";summary.setText("Reader verification required.");status.setText(msg);}});
            }finally{runOnUiThread(()->{busy=false;v90Running=false;update();if(autoScan&&active&&info!=null)handler.postDelayed(scanAgain,500);});}
        });
    }
    private void probe(){
        // Even a failed explicit re-probe invalidates the old session.
        identity.clear();info=null;readerName="";summary.setText("Reader verification required.");update();
        UsbDevice d=prepare(true);if(d==null)return;
        readerName=d.getDeviceName();summary.setText("Reading sensor parameters…");
        operation(d,(device,reader,g)->{
            As608Protocol.Parameters p=reader.probe();boolean[] occupied=reader.occupied(p);int count=0;for(boolean used:occupied)if(used)count++;final int verifiedCount=count;
            StringBuilder inventory=new StringBuilder();
            if(p.capacity>=4)for(int i=0;i<4;i++)inventory.append("\n").append(As608LabIdentity.LABELS[i]).append(": slot ").append(p.capacity-4+i).append(occupied[p.capacity-4+i]?" occupied (unverified)":" empty");
            runOnUiThread(()->{if(valid(g)){
                info=p;scannerDisconnected=false;summary.setText("AS608 protocol response verified\nCapacity: "+p.capacity+" • Stored: "+verifiedCount+"\nSecurity level: "+p.security+" • Baud: "+p.baud+inventory.toString());
                status.setText("Read-only probe complete. Physical identity security is not yet verified.");update();
            }});
        });
    }
    private UsbDevice sameReader(){
        UsbDevice d=prepare(false);
        if(d==null||!d.getDeviceName().equals(readerName)){identity.clear();info=null;summary.setText("Reader changed. Recheck hardware.");update();return null;}
        return d;
    }
    private void refreshDeviceProfile(){
        try{deviceStatus.setText("Offline device: "+deviceProfile.id()+"\nAssignment: "+V91DeviceProfile.branch(deviceProfile.terminal())+"\nSynthetic profile • HQ status below");}
        catch(RuntimeException e){deviceStatus.setText("Device profile unavailable; no central registration.");}
    }
    private void assignSyntheticDevice(){
        if(!active||busy||autoScan||!journalReady)return;
        final int locked=boundTerminal;
        String[] choices=new String[locked==0?12:1];for(int i=0;i<choices.length;i++)choices[i]=V91DeviceProfile.branch(locked==0?i+1:locked);
        new AlertDialog.Builder(this).setTitle("Synthetic terminal assignment")
          .setItems(choices,(dialog,index)->{
            int requested=locked==0?index+1:locked;
            if(!active||busy||autoScan||!V95LabReadiness.canAssign(journalReady,boundTerminal,requested))return;
            try{deviceProfile.assign(requested);refreshDeviceProfile();update();}
            catch(RuntimeException e){status.setText("Assignment not verified.");}
          }).setNegativeButton("Cancel",null).show();
    }
    private void recoverPair(){
        if(!active||busy||autoScan||info==null||info.capacity<4)return;
        final int selected=employee.getSelectedItemPosition(),capacity=info.capacity;
        if(selected<0||selected>1)return;
        UsbDevice d=sameReader();if(d==null)return;
        new AlertDialog.Builder(this).setTitle("Supervised synthetic recovery")
          .setMessage("Only the original consenting synthetic volunteer may reverify both thumbs. Occupancy alone does not establish identity. No templates will be written.")
          .setNegativeButton("Cancel",null).setPositiveButton("Verify both",(dialog,which)->{
            if(!active||busy||autoScan||info==null||info.capacity!=capacity)return;
            UsbDevice current=sameReader();if(current==null)return;
            operation(current,(device,reader,g)->{
                As608Protocol.Parameters p=reader.probe();
                if(p.capacity!=capacity)throw new IOException("Reader capacity changed.");
                int right=As608LabIdentity.slotFor(capacity,selected*2);
                boolean[] before=reader.occupied(p);
                if(!before[right]||!before[right+1])throw new IOException("Both reserved slots must be occupied.");
                progress(g,"Original volunteer: verify RIGHT thumb");
                As608Protocol.Match a=reader.identify(p,msg->progress(g,msg));
                if(a==null||a.slot!=right)throw new IOException("Right thumb verification failed.");
                progress(g,"Original volunteer: verify LEFT thumb");
                As608Protocol.Match b=reader.identify(p,msg->progress(g,msg));
                if(b==null||b.slot!=right+1||!java.util.Arrays.equals(before,reader.occupied(p)))throw new IOException("Left thumb or inventory verification failed.");
                runOnUiThread(()->{if(valid(g)){identity.verifiedEnrollment(capacity,selected*2);identity.verifiedEnrollment(capacity,selected*2+1);status.setText("Synthetic pair reverified for this session only.");update();}});
            });
          }).show();
    }
    private void confirmV90(){
        if(!active||busy||autoScan||info==null)return;
        final int selectedEmployee=employee.getSelectedItemPosition();
        if(selectedEmployee<0||selectedEmployee>1)return;
        new AlertDialog.Builder(this).setTitle("Enroll TEST-00"+(selectedEmployee+1))
          .setMessage("Use one consenting test volunteer, never a production employee. Two empty reserved slots are required. Templates remain on the reader even after cancellation. No payroll or employee binding.")
          .setNegativeButton("Cancel",null).setPositiveButton("Start test",(dialog,which)->{
            if(!active||busy||autoScan||info==null)return;
            UsbDevice d=sameReader();if(d==null)return;
            final int capacity=info.capacity;
            v90Running=true;
            operation(d,(device,reader,g)->{
                if(reader.probe().capacity!=capacity)throw new IOException("Reader capacity changed.");
                V90As608Enrollment.Result result=new V90As608Enrollment().run(reader,msg->progress(g,msg),selectedEmployee);
                runOnUiThread(()->{if(valid(g)){
                    int right=result.rightSlot-(capacity-4),left=result.leftSlot-(capacity-4);
                    if(right!=selectedEmployee*2||left!=right+1){
                        info=null;readerName="";identity.clear();
                        summary.setText("Unexpected test slot pair. Recheck reader; no capture enabled.");update();return;
                    }
                    v90Mode=true;
                    identity.verifiedEnrollment(capacity,right);
                    identity.verifiedEnrollment(capacity,left);
                    summary.setText("Synthetic pair verified. Enroll second volunteer or start automatic dual-thumb test.");
                    status.setText("RIGHT verified: slot "+result.rightSlot+"\nLEFT verified: slot "+result.leftSlot+"\nNo production enrollment or payroll write.");
                    update();
                }});
            });
          }).show();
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
    private void showJournal(EnterpriseLabQueueStore.Result r){if(!isFinishing()&&!isDestroyed()){
        boundTerminal=r.boundTerminal;journalCount=r.count;journalReady=true;
        journalStatus.setText("Encrypted signed test events: "+r.count+" / "+EnterpriseLabQueue.LIMIT+" • TEST-001: "+r.first+" • TEST-002: "+r.second+"\nJournal terminal: "+V91DeviceProfile.branch(boundTerminal)+" • Synthetic only · HQ lab only if provisioned");update();
    }}
    private void showReceipt(int label,EnterpriseLabQueueStore.Result result){
        String action=result.action;
        String greeting="MAIN IN".equals(action)?"Welcome": "MAIN OUT".equals(action)?"Thank you":action.endsWith(" START")?"Enjoy your break":action.endsWith(" END")?"Welcome back":"Review required";
        String message="Test Volunteer "+(label/2+1)+" • TEST-00"+(label/2+1)+"\n"+action+" • "+greeting;
        if(action.endsWith(" END")&&result.remainingBreakMillis>=0){
            long minutes=result.remainingBreakMillis/60000;
            message+=String.format(java.util.Locale.US,"\nRemaining break: %02d:%02d",minutes/60,minutes%60);
        }
        receipt.setText(message+"\nSaved locally • Synthetic only");
        handler.removeCallbacks(clearReceipt);handler.postDelayed(clearReceipt,1000);
    }
    private void stopAuto(){autoScan=false;handler.removeCallbacks(scanAgain);generation++;}
    private void identify(){
        if(!active||busy||!captureBlocker().isEmpty()){stopAuto();update();return;}UsbDevice d=sameReader();if(d==null){stopAuto();update();return;}final int capacity=info.capacity;final int terminal=deviceProfile.terminal();
        operation(d,(device,reader,g)->{
            As608Protocol.Parameters p=reader.probe();if(p.capacity!=capacity)throw new IOException("Reader capacity changed.");
            long started=SystemClock.elapsedRealtime();As608Protocol.Match match;
            try{match=reader.identify(p,msg->progress(g,msg));}
            catch(As608Protocol.WaitTimeout e){progress(g,e.getMessage());return;}
            long elapsed=SystemClock.elapsedRealtime()-started;if(!active||generation!=g)return;
            if(match==null){progress(g,"No matching fingerprint. No test capture.");return;}
            int test=identity.labelFor(match.slot);
            if(test<0||!V95LabReadiness.verifiedPair(identity,capacity,test/2)){progress(g,"Unmapped or incomplete pair: no test capture accepted.");return;}
            if(!active||generation!=g||!journalReady)return;
            try{
                EnterpriseLabQueueStore.Result result=v90Mode?signedJournal.capture(terminal,match.slot,test,System.currentTimeMillis()):journal.capture(test,System.currentTimeMillis());
                syncWorker.kick();runOnUiThread(()->{showJournal(result);if(valid(g)){showReceipt(test,result);status.setText(As608LabIdentity.LABELS[test]+"\nAutomatic "+result.action+" • score "+match.score+"\n"+elapsed+" ms including finger placement\nEncrypted TEST CAPTURE ONLY — no payroll write.");}});
            }catch(IllegalStateException e){progress(g,e.getMessage()+" No test capture.");if(e.getMessage()!=null&&e.getMessage().contains("journal full"))runOnUiThread(()->{if(valid(g)){stopAuto();update();}});}
            catch(Exception e){runOnUiThread(()->{if(!isDestroyed()){journalReady=false;stopAuto();status.setText("Encrypted test journal save not verified. Preserve data and recheck; no payroll write.");update();}});}
        });
    }
    @Override protected void onResume(){super.onResume();active=true;update();if(syncWorker!=null)syncWorker.start();handler.removeCallbacks(tick);handler.post(tick);}
    @Override protected void onPause(){active=false;if(syncWorker!=null)syncWorker.pause();handler.removeCallbacks(tick);handler.removeCallbacks(clearReceipt);clearReceipt.run();stopAuto();generation++;identity.clear();info=null;readerName="";if(summary!=null)summary.setText("Reader recheck required after returning.");if(status!=null)status.setText("Test session paused. Local labels cleared; sensor templates retained.");super.onPause();}
    @Override protected void onDestroy(){active=false;if(syncWorker!=null)syncWorker.close();stopAuto();generation++;worker.shutdownNow();if(receiverRegistered)try{unregisterReceiver(receiver);}catch(RuntimeException ignored){}super.onDestroy();}
}

