package com.hasani.attendance.test;
public final class UltraReceiptTest {
  private static int n;
  private static void check(boolean ok){n++;if(!ok)throw new AssertionError("Ultra receipt check "+n);}
  public static void main(String[] args){
    check("WELCOME TO HASANI BOOKS".equals(UltraReceipt.greeting("MAIN IN")));
    check("ENJOY YOUR BREAK".equals(UltraReceipt.greeting("MORNING IN")));
    check("WELCOME BACK".equals(UltraReceipt.greeting("AFTERNOON OUT")));
    check("THANK YOU FOR TODAY".equals(UltraReceipt.greeting("MAIN OUT")));
    check("ATTENDANCE CAPTURED".equals(UltraReceipt.greeting("PENDING REVIEW")));
    check("Welcome to Hasani Books".equals(UltraReceipt.voice("MAIN IN",false)));
    check("Welcome to Hasani Books".equals(UltraReceipt.voice("MAIN IN",true)));
    check("Enjoy your break.".equals(UltraReceipt.voice("MORNING IN",false)));
    check("Welcome back.".equals(UltraReceipt.voice("AFTERNOON OUT",false)));
    check("Thank you. See you again.".equals(UltraReceipt.voice("MAIN OUT",true)));
    check(UltraReceipt.voice("PENDING REVIEW",false).contains("Administrator review"));
    check(UltraReceipt.netSeconds(32400,5400,"21:00:00")==37800);
    check(UltraReceipt.netSeconds(32400,3600,"17:30:00")==27000);
    check(UltraReceipt.netSeconds(32400,5400,"18:00:00")==27000);
    check(UltraReceipt.netSeconds(32400,3600,"08:00:00")==-1);
    check(UltraReceipt.netSeconds(32400,3600,"09:30:00")==-1);
    check(UltraReceipt.netSeconds(32400,-1,"21:00:00")==-1);
    check("10:30:00".equals(UltraReceipt.duration(37800)));
    BreakBalance.Result r=BreakBalance.calculate(5400,1500,46800,"ASSIGNED","13:30:00");
    check(r.allowanceSeconds==5400&&r.usedSeconds==3300&&r.remainingSeconds==2100&&r.remainingPercent()==38);
    check(BreakBalance.calculate(3600,3300,61200,"ASSIGNED","17:10:00").remainingPercent()==0);
    check(BreakBalance.calculate(0,0,36000,"ASSIGNED","10:00:00").remainingPercent()==0);
    String departure=UltraReceipt.departureSummary(32400,5400,"21:00:00");
    check(departure.contains("Arrival 09:00:00  |  Departure 21:00:00"));
    check(departure.contains("Gross 12:00:00  |  Breaks 01:30:00"));
    check(departure.endsWith("10:30:00"));
    check(UltraReceipt.departureSummary(32400,3600,"17:30:00").endsWith("07:30:00"));
    check(UltraReceipt.departureSummary(32400,5400,"18:00:00").endsWith("07:30:00"));
    check(UltraReceipt.departureSummary(-1,5400,"21:00:00").equals("Departure summary unavailable"));
    check(UltraReceipt.departureSummary(32400,5400,"08:00:00").equals("Departure summary unavailable"));
    System.out.println("Ultra receipt: "+n+" checks passed");
  }
}
