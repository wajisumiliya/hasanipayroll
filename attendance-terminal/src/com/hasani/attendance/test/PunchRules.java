package com.hasani.attendance.test;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.ZoneId;

public final class PunchRules {
    private PunchRules(){}
    public static final ZoneId ZONE=ZoneId.of("Asia/Kuala_Lumpur");
    public static final String[] ACTIONS={"MAIN IN","MAIN OUT","MORNING IN","MORNING OUT","AFTERNOON IN","AFTERNOON OUT","EVENING IN","EVENING OUT"};
    public static final int MAIN_IN=1, MAIN_OUT=2;
    public static int bit(String action){for(int i=0;i<ACTIONS.length;i++)if(ACTIONS[i].equals(action))return 1<<i;return 0;}
    public static boolean has(int mask,String action){return (mask&bit(action))!=0;}
    public static boolean mainInWindow(LocalTime t){return !t.isBefore(LocalTime.of(5,0))&&t.isBefore(LocalTime.of(13,0));}
    public static boolean mainOutWindow(LocalTime t){return !t.isBefore(LocalTime.of(14,0));}
    public static boolean openBreak(int mask){for(int i=2;i<8;i+=2)if((mask&(1<<i))!=0&&(mask&(1<<(i+1)))==0)return true;return false;}
    public static boolean allowed(String a,int m,LocalTime t){
      int b=bit(a);if(b==0||(m&b)!=0)return false;
      if(b==MAIN_IN)return (m&MAIN_OUT)==0&&mainInWindow(t);
      if(b==MAIN_OUT)return (m&MAIN_IN)!=0&&mainOutWindow(t);
      if((m&MAIN_IN)==0||(m&MAIN_OUT)!=0)return false;
      int i=Integer.numberOfTrailingZeros(b);
      if((i&1)==0)return !openBreak(m);
      return (m&(1<<(i-1)))!=0;
    }
    // Offline demo only: allow each named break to be tested without MAIN or other breaks.
    public static boolean allowedLocal(String a,int m,LocalTime t){
      int b=bit(a);if(b==0||(m&b)!=0)return false;
      if(b==MAIN_IN||b==MAIN_OUT)return allowed(a,m,t);
      int i=Integer.numberOfTrailingZeros(b);
      return (i&1)==0||(m&(1<<(i-1)))!=0;
    }
    public static String nextMain(int m){return (m&MAIN_OUT)!=0?"COMPLETE":(m&MAIN_IN)!=0?"MAIN OUT":"MAIN IN";}
    public static String status(int mask){return (mask&MAIN_OUT)!=0?(openBreak(mask)?"CLOCKED OUT • INCOMPLETE BREAK":"CLOCKED OUT"):(mask&MAIN_IN)!=0?(openBreak(mask)?"ON BREAK":"WORKING"):"NOT CLOCKED IN";}
}
