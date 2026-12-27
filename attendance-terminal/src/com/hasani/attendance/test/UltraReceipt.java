package com.hasani.attendance.test;

import java.time.LocalTime;
import java.util.Locale;

/** Read-only wording, colors, and time formatting for the employee confirmation. */
final class UltraReceipt {
  static int kind(String action){
    if("MAIN IN".equals(action))return 1;
    if("MAIN OUT".equals(action))return 4;
    if(BreakBalance.isReturn(action))return 3;
    if("MORNING IN".equals(action)||"AFTERNOON IN".equals(action)||"EVENING IN".equals(action))return 2;
    return 0;
  }
  static String greeting(String action){
    switch(kind(action)){
      case 1:return "WELCOME TO WORK";
      case 2:return "ENJOY YOUR BREAK";
      case 3:return "WELCOME BACK";
      case 4:return "THANK YOU FOR TODAY";
      default:return "ATTENDANCE CAPTURED";
    }
  }
  static String voice(String action,boolean committed){
    String prefix;
    switch(kind(action)){
      case 1:prefix="Welcome to work.";break;
      case 2:prefix="Enjoy your break.";break;
      case 3:prefix="Welcome back.";break;
      case 4:prefix="Thank you for today.";break;
      default:return "Punch captured. Administrator review pending.";
    }
    return prefix+(committed?" Attendance recorded.":" Saved on device. Payroll sync pending.");
  }
  static long netSeconds(long start,long breaks,String stamp){
    if(start<0||start>=86400||breaks<0||breaks>86400||stamp==null||!stamp.matches("[0-9]{2}:[0-9]{2}:[0-9]{2}"))return -1;
    try{
      long gross=LocalTime.parse(stamp).toSecondOfDay()-start;
      return gross>=breaks?gross-breaks:-1;
    }catch(Exception invalid){return -1;}
  }
  static String duration(long seconds){
    seconds=Math.max(0,seconds);
    return String.format(Locale.ENGLISH,"%02d:%02d:%02d",seconds/3600,(seconds/60)%60,seconds%60);
  }
}
