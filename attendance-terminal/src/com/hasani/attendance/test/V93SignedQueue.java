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
 String enqueue(int terminal,int slot,int employee,boolean right,String action,long millis)throws Exception{
  if(terminal<1||terminal>12||slot<0||slot>1023||employee<1||employee>2||millis<=0||action==null||!(right?action.matches("MAIN (IN|OUT)"):action.matches("(MORNING|AFTERNOON|EVENING) (IN|OUT)")))throw new SecurityException("Invalid synthetic event");
  String suffix=String.format(java.util.Locale.US,"%02d",terminal),id=UUID.randomUUID().toString(),reader="LAB-"+suffix;
  JSONObject event=new JSONObject().put("eventId",id).put("readerId",reader).put("branchId","TEST-BRANCH-"+suffix).put("employeeId","TEST-00"+employee).put("thumb",right?"RIGHT_THUMB":"LEFT_THUMB").put("action",action).put("capturedAt",new DateTimeFormatterBuilder().appendInstant(3).toFormatter().format(Instant.ofEpochMilli(millis)));
  String canonical="{\"eventId\":"+JSONObject.quote(id)+",\"readerId\":"+JSONObject.quote(reader)+",\"branchId\":"+JSONObject.quote("TEST-BRANCH-"+suffix)+",\"employeeId\":"+JSONObject.quote("TEST-00"+employee)+",\"thumb\":"+JSONObject.quote(right?"RIGHT_THUMB":"LEFT_THUMB")+",\"action\":"+JSONObject.quote(action)+",\"capturedAt\":"+JSONObject.quote(event.getString("capturedAt"))+"}";
  byte[] digestBytes=MessageDigest.getInstance("SHA-256").digest(canonical.getBytes(StandardCharsets.UTF_8));StringBuilder hex=new StringBuilder();for(byte b:digestBytes)hex.append(String.format(java.util.Locale.US,"%02x",b&255));
  String digest=hex.toString();
  byte[] old=store.read(),next=null;
  try{JSONArray rows=old.length==0?new JSONArray():new JSONArray(new String(old,StandardCharsets.UTF_8));if(rows.length()>=128)throw new IllegalStateException("Queue full");
   rows.put(new JSONObject().put("event",event).put("digest",digest).put("slot",slot).put("signature",signer.signSynthetic(reader,slot,digest)).put("acknowledged",false));
   next=rows.toString().getBytes(StandardCharsets.UTF_8);store.replace(old,next);return id;
  }finally{Arrays.fill(old,(byte)0);if(next!=null)Arrays.fill(next,(byte)0);}
 }
 // Only call with a receipt from a trusted in-process rehearsal transport.
 void acknowledge(JSONObject receipt)throws Exception{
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
