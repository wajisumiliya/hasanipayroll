package com.hasani.attendance.test;
import java.time.LocalTime;
public class PunchRulesTest {
 static int count=0;
 static void expect(boolean b,String msg){count++;if(!b)throw new AssertionError(msg);}
 static boolean a(String x,int m,String t){return PunchRules.allowed(x,m,LocalTime.parse(t));}
 static int mark(int m,String s){return m|PunchRules.bit(s);}
 public static void main(String[] args){
  expect(!a("MAIN IN",0,"04:59:59"),"before opening");
  expect(a("MAIN IN",0,"05:00"),"IN opening");
  expect(a("MAIN IN",0,"12:59:59"),"last IN second");
  expect(a("MAIN IN",0,"13:00"),"late first IN allowed");
  expect(a("MAIN IN",0,"19:45"),"evening first IN allowed");
  expect(a("MAIN IN",0,"23:59:59"),"IN allowed until midnight");
  expect(!a("MAIN OUT",0,"14:00"),"no OUT without IN");
  int m=mark(0,"MAIN IN");
  expect(!a("MAIN IN",m,"09:00"),"duplicate IN");
  expect(PunchRules.nextMain(m).equals("MAIN OUT"),"OUT visible next");
  expect(!a("MAIN OUT",m,"13:59:59"),"OUT not yet");
  expect(a("MAIN OUT",m,"14:00"),"OUT opens");
  expect(a("MAIN OUT",m,"23:59:59"),"OUT last second");
  expect(!a("MAIN OUT",m,"00:00"),"midnight closes");
  for(String p:new String[]{"MORNING","AFTERNOON","EVENING"}){
    expect(a(p+" IN",m,"10:00"),"start "+p);
    expect(!a(p+" OUT",m,"10:00"),"cannot end first "+p);
    m=mark(m,p+" IN");
    expect(!a(p+" IN",m,"10:00"),"duplicate start "+p);
    expect(a(p+" OUT",m,"10:01"),"end "+p);
    for(String other:new String[]{"MORNING","AFTERNOON","EVENING"})expect(!a(other+" IN",m,"10:01"),"overlap blocked "+other);
    m=mark(m,p+" OUT");
    expect(!a(p+" OUT",m,"10:02"),"duplicate end "+p);
  }
  expect(a("MAIN OUT",m,"14:00"),"all breaks completed");
  m=mark(m,"MAIN OUT");
  expect(PunchRules.nextMain(m).equals("COMPLETE"),"no further main punch");
  expect(!a("MAIN IN",m,"12:00"),"no repeated daily shift");
  expect(!a("MAIN OUT",m,"15:00"),"duplicate main OUT");
  expect(!a("EVENING IN",m,"15:00"),"no break after main OUT");
  expect(!a("MORNING IN",0,"09:00"),"no break before main IN");
  expect(a("MAIN IN",0,"05:00"),"fresh day opens");
  int incomplete=mark(mark(mark(0,"MAIN IN"),"MORNING IN"),"MAIN OUT");
  expect(PunchRules.status(incomplete).contains("INCOMPLETE BREAK"),"unfinished break flagged");
  for(String period:new String[]{"MORNING","AFTERNOON","EVENING"}){
    expect(PunchRules.allowedLocal(period+" IN",0,LocalTime.NOON),"local IN without main");
    expect(!PunchRules.allowedLocal(period+" OUT",0,LocalTime.NOON),"local OUT requires IN");
    int bm=mark(0,period+" IN");
    expect(PunchRules.allowedLocal(period+" OUT",bm,LocalTime.NOON),"local OUT after IN");
    expect(!PunchRules.allowedLocal(period+" IN",bm,LocalTime.NOON),"local duplicate IN");
    expect(!PunchRules.allowedLocal(period+" OUT",mark(bm,period+" OUT"),LocalTime.NOON),"local duplicate OUT");
  }
  System.out.println("PASS: "+count+" punch-rule assertions");
 }
}
