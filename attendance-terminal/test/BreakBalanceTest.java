package com.hasani.attendance.test;
public final class BreakBalanceTest {
  static int checks;
  static void check(boolean ok){checks++;if(!ok)throw new AssertionError("Check "+checks);}
  public static void main(String[] args){
    check(BreakBalance.calculate(3600,0,36000,"ASSIGNED","10:20:00").remainingSeconds==2400);
    check(BreakBalance.calculate(3600,1200,46800,"ASSIGNED","13:15:00").remainingSeconds==1500);
    check(BreakBalance.calculate(5400,2100,61200,"ASSIGNED","17:30:00").remainingSeconds==1500);
    check(BreakBalance.calculate(5400,3600,61200,"ASSIGNED","17:30:00").remainingSeconds==0);
    check(BreakBalance.calculate(3600,3300,61200,"ASSIGNED","17:10:00").remainingSeconds==-300);
    check(BreakBalance.calculate(3600,3300,61200,"ASSIGNED","17:10:00").label().contains("EXCEEDED"));
    check(BreakBalance.calculate(5400,0,36000,"PROVISIONAL","10:20:00").label().contains("Provisional"));
    check(BreakBalance.calculate(-1,0,36000,"ASSIGNED","10:20:00")==null);
    check(BreakBalance.calculate(3600,0,36000,"ASSIGNED","09:59:59")==null);
    check(BreakBalance.calculate(3600,0,36000,"UNKNOWN","10:20:00")==null);
    check(BreakBalance.calculate(3600,0,36000,"ASSIGNED","25:20:00")==null);
    check(BreakBalance.isReturn("MORNING OUT")&&BreakBalance.isReturn("AFTERNOON OUT")&&BreakBalance.isReturn("EVENING OUT"));
    check(!BreakBalance.isReturn("MAIN OUT")&&!BreakBalance.isReturn("PENDING REVIEW")&&!BreakBalance.isReturn("MORNING IN"));
    System.out.println("Break balance: "+checks+" checks passed");
  }
}
