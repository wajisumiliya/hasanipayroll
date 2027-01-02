package com.hasani.attendance.test;
import android.content.Context;
import java.util.Arrays;

/** Synthetic history only. No network or acknowledgement deletion. */
final class V90SyntheticJournal {
 private final V90QueueStore store;
 V90SyntheticJournal(Context context){store=new V90QueueStore(context);}
 private EnterpriseLabQueue decode(byte[] bytes)throws Exception{
  return bytes.length==0?new EnterpriseLabQueue():EnterpriseLabQueue.decode(bytes);
 }
 EnterpriseLabQueueStore.Result capture(int label,long time)throws Exception{
  byte[] old=store.read(),next=null;
  try{
   EnterpriseLabQueue q=decode(old);
   EnterpriseLabQueue.Event event=q.capture(label,time);
   next=q.encode();store.replace(old,next);
   EnterpriseLabQueueStore.Result result=new EnterpriseLabQueueStore.Result(event.action,q);result.remainingBreakMillis=q.remainingBreakMillis(label/2,time);return result;
  }finally{Arrays.fill(old,(byte)0);if(next!=null)Arrays.fill(next,(byte)0);}
 }
 EnterpriseLabQueueStore.Result status()throws Exception{
  byte[] old=store.read();try{return new EnterpriseLabQueueStore.Result("",decode(old));}finally{Arrays.fill(old,(byte)0);}
 }
}
