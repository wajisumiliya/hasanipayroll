package com.hasani.attendance.test;

import android.content.Context;
import org.json.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.*;

/** One foreground-lifecycle background worker. No network until explicit
 * private lab provisioning. Queue rows survive failure and are never deleted. */
final class V100SyncWorker {
 interface Listener {void status(String text);}
 private final V93SignedQueue queue;
 private final V93SignedStore credentials;
 private final V92LabSigningKey signer=new V92LabSigningKey();
 private final ScheduledExecutorService executor=Executors.newSingleThreadScheduledExecutor();
 private final Listener listener;
 private volatile int terminal;
 private volatile String scanner="UNVERIFIED";
 private volatile boolean running,closed,pauseRequested;
 private boolean scheduled;
 private int failures;
 V100SyncWorker(Context context,V93SignedQueue queue,Listener listener){
  this.queue=queue;this.listener=listener;
  credentials=new V93SignedStore(context,"v100-lab-sync.bin","hasani_v100_lab_sync","HASANI-V100-LAB-SYNC");
 }
 void state(int terminal,String scanner){this.terminal=terminal;this.scanner=scanner;}
 void start(){running=true;kick();}
 void pause(){running=false;}
 void close(){running=false;closed=true;executor.shutdownNow();}
 synchronized void kick(){schedule(0);}
 private synchronized void schedule(long delay){
  if(!running||closed||scheduled)return;
  scheduled=true;executor.schedule(()->{
   synchronized(this){scheduled=false;}
   if(!running||closed)return;
   long next=10000;
   try{if(cycle()){failures=0;}else next=10000;}
   catch(Exception e){failures++;next=V100SyncPolicy.delayMillis(failures);listener.status("HQ sync deferred • encrypted events retained");}
   schedule(next);
  },delay,TimeUnit.MILLISECONDS);
 }
 private JSONObject read()throws Exception{
  byte[] bytes=credentials.read();try{return bytes.length==0?null:new JSONObject(new String(bytes,StandardCharsets.UTF_8));}finally{Arrays.fill(bytes,(byte)0);}
 }
 private void save(JSONObject value)throws Exception{
  byte[] old=credentials.read(),next=value.toString().getBytes(StandardCharsets.UTF_8);
  try{credentials.replace(old,next);}finally{Arrays.fill(old,(byte)0);Arrays.fill(next,(byte)0);}
 }
 private String token(){byte[] random=new byte[32];new SecureRandom().nextBytes(random);StringBuilder s=new StringBuilder();for(byte b:random)s.append(String.format(Locale.US,"%02x",b&255));Arrays.fill(random,(byte)0);return s.toString();}
 void provision(String json,int terminal,Listener result){
  if(closed)return;
  executor.execute(()->{try{
   if(json==null||json.length()>4096)throw new SecurityException("Invalid provisioning");
   JSONObject c=new JSONObject(json);
   String id=V100SyncPolicy.terminal(terminal),endpoint=c.getString("endpoint"),pin=c.getString("pin"),token=c.getString("token");
   long expires=c.getLong("expires"),now=System.currentTimeMillis();
   if(!id.equals(c.getString("terminal"))||!V100SyncPolicy.endpoint(new URL(endpoint))||!V100SyncPolicy.token(pin)||!V100SyncPolicy.token(token)||expires<=0||expires>now+600000L||expires<now-30L*86400000L)throw new SecurityException("Invalid provisioning");
   queue.pending(terminal); // ensure journal is readable and bound to this terminal
   JSONObject previous=read();
   if(previous!=null&&(!id.equals(previous.getString("terminal"))||!endpoint.equals(previous.getString("endpoint"))||!pin.equals(previous.getString("pin"))))throw new SecurityException("Existing lab binding cannot change");
   if(previous!=null){previous.put("enabled",true);save(previous);}
   else save(new JSONObject().put("terminal",id).put("endpoint",endpoint).put("pin",pin).put("token",token).put("expires",expires).put("enabled",true));
   pauseRequested=false;result.status("Isolated HQ credentials saved");kick();
  }catch(Exception e){result.status("Provisioning rejected • existing events preserved");}});
 }
 void setEnabled(boolean enabled,Listener result){
  if(closed)return;if(!enabled)pauseRequested=true;executor.execute(()->{try{JSONObject c=read();if(c==null){result.status("HQ not provisioned");return;}c.put("enabled",enabled);save(c);pauseRequested=!enabled;result.status(enabled?"HQ sync enabled":"HQ sync disabled • offline only");if(enabled)kick();}catch(Exception e){result.status("HQ setting not saved");}});
 }
 private JSONObject send(JSONObject c,JSONObject body)throws Exception{
  return V97HttpsTransport.send(new URL(c.getString("endpoint")),c.getString("terminal"),c.getString("token"),c.getString("pin"),body);
 }
 private void renew(JSONObject c)throws Exception{
  if(!c.has("intent")){c.put("intent",token());save(c);} // persist before any network call
  String next=c.getString("intent");
  JSONObject response=send(c,new JSONObject().put("operation","resume").put("nextToken",next).put("signature",signer.signRecovery(c.getString("terminal"),c.getString("token"),next)));
  long expiry=response.getLong("expires");if(!next.equals(response.getString("token"))||expiry<=0||expiry>System.currentTimeMillis()+600000L)throw new SecurityException("Invalid renewal receipt");
  c.put("token",next).put("expires",expiry);c.remove("intent");save(c);
 }
 private boolean cycle()throws Exception{
  JSONObject c=read();
  if(c==null||!c.optBoolean("enabled")||pauseRequested){listener.status("HQ sync disabled • offline capture");return false;}
  int n=terminal;if(n<1||n>12||!V100SyncPolicy.terminal(n).equals(c.getString("terminal"))){listener.status("HQ sync paused • terminal mismatch");return false;}
  if(c.has("intent")||V100SyncPolicy.renew(c.getLong("expires"),System.currentTimeMillis()))renew(c);
  if(V100SyncPolicy.renew(c.getLong("expires"),System.currentTimeMillis()))renew(c);
  JSONArray rows=queue.pending(n);
  for(int i=0;i<rows.length()&&i<16&&running&&!closed&&!pauseRequested;i++){
   if(V100SyncPolicy.renew(c.getLong("expires"),System.currentTimeMillis()))renew(c);
   JSONObject row=rows.getJSONObject(i);
   try{JSONObject reply=send(c,new JSONObject().put("operation","capture").put("event",row.getJSONObject("event")).put("slot",row.getInt("slot")).put("signature",row.getString("signature")));
   if(!V100SyncPolicy.receipt(row.getJSONObject("event").getString("eventId"),row.getString("digest"),reply.optString("eventId"),reply.optString("digest"),reply.optString("status"),Boolean.FALSE.equals(reply.opt("payrollCommitted"))))throw new SecurityException("Invalid receipt");
   queue.acknowledge(reply);
   }catch(Exception e){if(running&&!closed&&!pauseRequested)try{health(c,n,1);}catch(Exception ignored){}throw e;}
  }
  if(!running||closed||pauseRequested)return false;
  health(c,n,0);return true;
 }
 private void health(JSONObject c,int n,int failed)throws Exception{
  int pending=queue.pending(n).length(),acked=queue.acknowledgedCount(n);
  JSONObject reply=send(c,new JSONObject().put("operation","heartbeat").put("scanner",scanner).put("pending",pending).put("acknowledged",acked).put("failed",Math.min(pending,failed)));
  if(!"SYNTHETIC_HEALTH_ACK".equals(reply.optString("status"))||!Boolean.FALSE.equals(reply.opt("payrollCommitted")))throw new SecurityException("Invalid health receipt");
  listener.status("HQ lab connected • "+pending+" pending • "+acked+" acknowledged");
 }
}
