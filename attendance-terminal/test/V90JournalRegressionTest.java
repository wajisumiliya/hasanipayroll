package com.hasani.attendance.test;
import java.time.Instant;
final class V90JournalRegressionTest {
 static void check(boolean ok){if(!ok)throw new AssertionError();}
 static void reject(Runnable r){try{r.run();}catch(IllegalStateException expected){return;}throw new AssertionError("Expected refusal");}
 public static void main(String[] args)throws Exception{
 long t=Instant.parse("2026-12-27T00:00:00Z").toEpochMilli();
 EnterpriseLabQueue q=new EnterpriseLabQueue();
 q.capture(0,t);
 q=EnterpriseLabQueue.decode(q.encode());
 final EnterpriseLabQueue restored=q;
 reject(()->restored.capture(0,t));
 reject(()->restored.capture(1,t+29999));
 check(restored.capture(2,t+1000).action.equals("MAIN IN"));
 check(restored.capture(1,t+30000).action.equals("BREAK 1 START"));
 check(EnterpriseLabQueue.decode(restored.encode()).size()==3);
 check(restored.remainingBreakMillis(0,t+30000)==5400000L);
 check(restored.capture(1,t+1830000).action.equals("BREAK 1 END"));
 check(restored.remainingBreakMillis(0,t+1830000)==3600000L);
 check(restored.remainingBreakMillis(1,t+1830000)==5400000L);
 check(EnterpriseLabQueue.decode(restored.encode()).remainingBreakMillis(0,t+1830000)==3600000L);
 check(restored.remainingBreakMillis(0,t+86400000)==5400000L);
 System.out.println("V9 synthetic journal restart and duplicate regression passed");
 }
}
