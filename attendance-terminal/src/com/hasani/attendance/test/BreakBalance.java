package com.hasani.attendance.test;

import java.time.LocalTime;
import java.util.Locale;

/** Presentation only: never authorizes, changes or confirms a payroll punch. */
final class BreakBalance {
  static boolean isReturn(String action){
    return "MORNING OUT".equals(action)||"AFTERNOON OUT".equals(action)||"EVENING OUT".equals(action);
  }
  static final class Result {
    final long remainingSeconds,allowanceSeconds,usedSeconds; final boolean provisional;
    Result(long allowance,long used,boolean provisional){allowanceSeconds=allowance;usedSeconds=used;remainingSeconds=allowance-used;this.provisional=provisional;}
    int remainingPercent(){return allowanceSeconds==0?0:(int)Math.max(0,Math.min(100,remainingSeconds*100/allowanceSeconds));}
    String label(){
      String title=remainingSeconds<0?"BREAK ALLOWANCE EXCEEDED":"DAILY BREAK BALANCE";
      long secs=Math.abs(remainingSeconds);
      String time=String.format(Locale.ENGLISH,"%02d:%02d:%02d",secs/3600,(secs/60)%60,secs%60);
      return title+"\n"+time+"\n"+(provisional?"Provisional branch allowance":"Estimated from assigned allowance");
    }
  }
  static Result calculate(long allowance,long previous,long start,String source,String captured){
    if(allowance<0||allowance>86400||previous<0||previous>86400||start<0||start>=86400||
       (!"ASSIGNED".equals(source)&&!"PROVISIONAL".equals(source)))return null;
    try{
      if(captured==null||!captured.matches("[0-9]{2}:[0-9]{2}:[0-9]{2}"))return null;
      long end=LocalTime.parse(captured).toSecondOfDay(),used=previous+end-start;
      if(end<start||used<0||used>86400)return null;
      return new Result(allowance,used,"PROVISIONAL".equals(source));
    }catch(Exception invalid){return null;}
  }
}
