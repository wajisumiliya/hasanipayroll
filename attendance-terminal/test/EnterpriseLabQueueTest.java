package com.hasani.attendance.test;
import java.time.*;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
final class EnterpriseLabQueueTest {
 static int checks;
 static void ok(boolean b){if(!b)throw new AssertionError("Failed check "+checks);checks++;}
 interface Work{void run()throws Exception;}
 static void fail(Work work){try{work.run();throw new AssertionError("Expected refusal");}catch(Exception expected){checks++;}}
 static long ms(String t){return Instant.parse("2026-12-27T"+t+"Z").toEpochMilli();}
 public static void main(String[] args)throws Exception{
  EnterpriseLabQueue q=new EnterpriseLabQueue();
  fail(()->q.capture(1,ms("01:00:00")));
  ok(q.capture(0,ms("01:00:00")).action.equals("MAIN IN"));
  ok(q.capture(2,ms("01:00:01")).action.equals("MAIN IN")); // different employee no global cooldown
  fail(()->q.capture(1,ms("01:00:02")));
  ok(q.capture(1,ms("01:01:00")).action.equals("BREAK 1 START"));
  fail(()->q.capture(0,ms("06:00:00"))); // no departure with open break
  ok(q.capture(1,ms("01:15:00")).action.equals("BREAK 1 END"));
  ok(q.capture(3,ms("01:16:00")).action.equals("BREAK 1 START"));
  ok(q.capture(1,ms("02:00:00")).action.equals("BREAK 2 START"));
  ok(q.capture(1,ms("02:30:00")).action.equals("BREAK 2 END"));
  ok(q.capture(1,ms("04:00:00")).action.equals("BREAK 3 START"));
  ok(q.capture(1,ms("04:45:00")).action.equals("BREAK 3 END"));
  ok(q.capture(1,ms("05:00:00")).action.equals("PENDING REVIEW"));
  fail(()->q.capture(0,ms("05:01:00"))); // before 14:00 MYT
  ok(q.capture(0,ms("09:00:00")).action.equals("MAIN OUT"));
  fail(()->q.capture(0,ms("09:05:00")));
  fail(()->q.capture(-1,ms("09:05:00")));
  KeyGenerator generator=KeyGenerator.getInstance("AES");generator.init(256);SecretKey key=generator.generateKey();
  byte[] encrypted=EnterpriseLabQueue.seal(key,q.encode());EnterpriseLabQueue restored=EnterpriseLabQueue.decode(EnterpriseLabQueue.open(key,encrypted));
  ok(restored.size()==q.size());ok(restored.count(0)==q.count(0));ok(restored.count(1)==2);
  fail(()->restored.capture(3,ms("01:16:10"))); // persisted cooldown
  ok(restored.capture(3,ms("01:46:00")).action.equals("BREAK 1 END"));
  byte[] corrupt=encrypted.clone();corrupt[corrupt.length-1]^=1;fail(()->EnterpriseLabQueue.open(key,corrupt));
  SecretKey wrong=generator.generateKey();fail(()->EnterpriseLabQueue.open(wrong,encrypted));
  fail(()->EnterpriseLabQueue.decode(new byte[9]));
  EnterpriseLabQueue full=new EnterpriseLabQueue();long day=86400000L;
  for(int i=0;i<EnterpriseLabQueue.LIMIT;i++)full.capture(0,ms("01:00:00")+i*day);
  ok(full.size()==EnterpriseLabQueue.LIMIT);fail(()->full.capture(2,ms("01:00:00")+EnterpriseLabQueue.LIMIT*day));
  ok(EnterpriseLabQueue.decode(full.encode()).size()==EnterpriseLabQueue.LIMIT);
  System.out.println("V7 encrypted dual-thumb synthetic journal: "+checks+" checks passed");
 }
}
