package com.hasani.attendance.test;
import android.content.Context;
import org.json.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.UUID;
import java.time.Instant;
import java.time.format.DateTimeFormatterBuilder;

final class V93SignedQueue {
 private final V93SignedStore store;
 private final V92LabSigningKey signer=new V92LabSigningKey();
 V93SignedQueue(Context c){store=new V93SignedStore(c);}
 private JSONObject signedRow(int terminal,int slot,int employee,boolean right,String action,long millis)throws Exception{
  if(terminal<1||terminal>12||slot<0||slot>1023||employee<1||employee>2||millis<=0||action==null||!(right?action.matches("MAIN (IN|OUT)"):action.matches("(MORNING|AFTERNOON|EVENING) (IN|OUT)")))throw new SecurityException("Invalid synthetic event");
  String suffix=String.format(java.util.Locale.US,"%02d",terminal),id=UUID.randomUUID().toString(),reader="LAB-"+suffix;
  JSONObject event=new JSONObject().put("eventId",id).put("readerId",reader).put("branchId","TEST-BRANCH-"+suffix).put("employeeId","TEST-00"+employee).put("thumb",right?"RIGHT_THUMB":"LEFT_THUMB").put("action",action).put("capturedAt",new DateTimeFormatterBuilder().appendInstant(3).toFormatter().format(Instant.ofEpochMilli(millis)));
  String canonical="{\"eventId\":"+JSONObject.quote(id)+",\"readerId\":"+JSONObject.quote(reader)+",\"branchId\":"+JSONObject.quote("TEST-BRANCH-"+suffix)+",\"employeeId\":"+JSONObject.quote("TEST-00"+employee)+",\"thumb\":"+JSONObject.quote(right?"RIGHT_THUMB":"LEFT_THUMB")+",\"action\":"+JSONObject.quote(action)+",\"capturedAt\":"+JSONObject.quote(event.getString("capturedAt"))+"}";
  byte[] digestBytes=MessageDigest.getInstance("SHA-256").digest(canonical.getBytes(StandardCharsets.UTF_8));StringBuilder hex=new StringBuilder();for(byte b:digestBytes)hex.append(String.format(java.util.Locale.US,"%02x",b&255));
  String digest=hex.toString();
  return new JSONObject().put("event",event).put("digest",digest).put("slot",slot).put("signature",signer.signSynthetic(reader,slot,digest)).put("acknowledged",false);
 }
 private JSONArray rows(byte[] old)throws Exception{return old.length==0?new JSONArray():new JSONArray(new String(old,StandardCharsets.UTF_8));}
 private int boundTerminal(JSONArray rows)throws Exception{
  if(rows.length()==0)return 0;
  int terminal=rows.getJSONObject(0).getInt("terminal");
  if(!V95LabReadiness.assigned(terminal))throw new SecurityException("Invalid journal terminal");
  for(int i=1;i<rows.length();i++)if(rows.getJSONObject(i).getInt("terminal")!=terminal)throw new SecurityException("Mixed journal terminals");
  return terminal;
 }
 private EnterpriseLabQueue history(JSONArray rows)throws Exception{
  EnterpriseLabQueue q=new EnterpriseLabQueue();
  for(int i=0;i<rows.length();i++){JSONObject r=rows.getJSONObject(i);if(!q.capture(r.getInt("label"),r.getLong("millis")).action.equals(r.getString("classified")))throw new SecurityException("Invalid history");}
  return q;
 }
 synchronized EnterpriseLabQueueStore.Result status()throws Exception{
  byte[] old=store.read();try{JSONArray entries=rows(old);EnterpriseLabQueueStore.Result result=new EnterpriseLabQueueStore.Result("",history(entries));result.boundTerminal=boundTerminal(entries);return result;}finally{Arrays.fill(old,(byte)0);}
 }
 synchronized EnterpriseLabQueueStore.Result capture(int terminal,int slot,int label,long millis)throws Exception{
  byte[] old=store.read(),next=null;
  try{
   JSONArray rows=rows(old);EnterpriseLabQueue q=history(rows);
   if(!V95LabReadiness.canAssign(true,boundTerminal(rows),terminal))throw new SecurityException("Terminal assignment changed");
   EnterpriseLabQueue.Event e=q.capture(label,millis);
   JSONObject row=signedRow(terminal,slot,label/2+1,label%2==0,V93ActionBridge.wire(e.action),millis);
   rows.put(row.put("label",label).put("millis",millis).put("classified",e.action).put("terminal",terminal));
   next=rows.toString().getBytes(StandardCharsets.UTF_8);store.replace(old,next);
   EnterpriseLabQueueStore.Result result=new EnterpriseLabQueueStore.Result(e.action,q);result.remainingBreakMillis=q.remainingBreakMillis(label/2,millis);result.boundTerminal=terminal;return result;
  }finally{Arrays.fill(old,(byte)0);if(next!=null)Arrays.fill(next,(byte)0);}
 }
 // Caller must match the exact submitted event and use the trusted lab transport.
 synchronized JSONArray pending(int terminal)throws Exception{
  byte[] old=store.read();
  try{
   JSONArray entries=rows(old);history(entries);
   if(!V95LabReadiness.canAssign(true,boundTerminal(entries),terminal))throw new SecurityException("Journal terminal mismatch");
   JSONArray pending=new JSONArray();
   for(int i=0;i<entries.length();i++){
    JSONObject row=entries.getJSONObject(i);
    if(!row.getBoolean("acknowledged"))pending.put(new JSONObject().put("event",row.getJSONObject("event")).put("digest",row.getString("digest")).put("slot",row.getInt("slot")).put("signature",row.getString("signature")));
   }
   return pending;
  }finally{Arrays.fill(old,(byte)0);}
 }
 synchronized int acknowledgedCount(int terminal)throws Exception{
  byte[] old=store.read();
  try{JSONArray entries=rows(old);if(!V95LabReadiness.canAssign(true,boundTerminal(entries),terminal))throw new SecurityException("Journal terminal mismatch");
   int count=0;for(int i=0;i<entries.length();i++)if(entries.getJSONObject(i).getBoolean("acknowledged"))count++;return count;
  }finally{Arrays.fill(old,(byte)0);}
 }
 synchronized void acknowledge(JSONObject receipt)throws Exception{
  if(!"SYNTHETIC_ACK".equals(receipt.optString("status"))||!Boolean.FALSE.equals(receipt.opt("payrollCommitted")))throw new SecurityException("Invalid rehearsal receipt");
  String id=receipt.getString("eventId"),digest=receipt.getString("digest");
  byte[] old=store.read(),next=null;
  try{
   JSONArray rows=old.length==0?new JSONArray():new JSONArray(new String(old,StandardCharsets.UTF_8));
   for(int i=0;i<rows.length();i++){
    JSONObject row=rows.getJSONObject(i);
    if(!id.equals(row.getJSONObject("event").getString("eventId")))continue;
    if(!digest.equals(row.getString("digest")))throw new SecurityException("Receipt digest mismatch");
    if(row.getBoolean("acknowledged"))return;
    row.put("acknowledged",true);next=rows.toString().getBytes(StandardCharsets.UTF_8);store.replace(old,next);return;
   }
   throw new SecurityException("Unknown receipt");
  }finally{Arrays.fill(old,(byte)0);if(next!=null)Arrays.fill(next,(byte)0);}
 }
}
