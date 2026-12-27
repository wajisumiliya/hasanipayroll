package com.hasani.attendance.test;
import java.util.Arrays;
public final class TerminalPresentationTest {
    static int checks;
    static void check(boolean ok){checks++;if(!ok)throw new AssertionError("check "+checks);}
    public static void main(String[] args){
        check(TerminalPresentation.hasTime("00:00"));
        check(TerminalPresentation.hasTime("23:59:59.12"));
        check(!TerminalPresentation.hasTime("—"));
        check(!TerminalPresentation.hasTime("25:00"));
        check(!TerminalPresentation.hasTime("09:99"));
        check(!TerminalPresentation.hasTime(null));
        check(TerminalPresentation.eligible("MAIN IN",true,true,Arrays.asList("MAIN IN")));
        check(!TerminalPresentation.eligible("MAIN IN",true,false,Arrays.asList("MAIN IN")));
        check(!TerminalPresentation.eligible("MAIN IN",false,true,Arrays.asList("MAIN IN")));
        check(!TerminalPresentation.eligible("MAIN OUT",true,true,Arrays.asList("MAIN IN")));
        check(!TerminalPresentation.eligible("UNKNOWN",true,true,Arrays.asList("UNKNOWN")));
        check(!TerminalPresentation.eligible("MAIN IN",true,true,null));
        check(TerminalPresentation.timeline(new String[]{"08:55","18:00","10:30","10:45","13:00",null,"—","invalid"}).equals(
            "08:55  ✓  Main IN\n10:30  ✓  Morning break start\n10:45  ✓  Morning break end\n13:00  ✓  Afternoon break start\n18:00  ✓  Main OUT"));
        check(TerminalPresentation.timeline(new String[8]).equals("No recorded punches today."));
        check(TerminalPresentation.timeline(null).equals("No recorded punches today."));
        check(TerminalPresentation.tabletLayout(1366,768));
        check(TerminalPresentation.tabletLayout(854,480));
        check(TerminalPresentation.tabletLayout(800,450));
        check(!TerminalPresentation.tabletLayout(480,854));
        check(TerminalPresentation.tabletLayout(640,360));
        check(!TerminalPresentation.tabletLayout(600,360));
        check(!TerminalPresentation.tabletLayout(700,320));
        check(TerminalPresentation.tabletHeroHeight(360)==223);
        check(TerminalPresentation.tabletHeroHeight(480)==297);
        check(TerminalPresentation.tabletHeroHeight(768)==460);
        check(TerminalPresentation.displayClock(java.time.LocalTime.of(0,5)).equals("00:05:00"));
        check(TerminalPresentation.displayClock(java.time.LocalTime.of(19,7,59)).equals("19:07:59"));
        check(TerminalPresentation.recordedClock("19:30:43").equals("19:30:43"));
        check(TerminalPresentation.recordedClock("08:00:01.123").equals("08:00:01"));
        check(TerminalPresentation.recordedClock("08:00").equals("—"));
        check(TerminalPresentation.recordedClock("99:00:00").equals("—"));
        check(TerminalPresentation.recordedClock(null).equals("—"));
        check(TerminalPresentation.preparedChallengeUsable(1000,1000,"2026-12-23","2026-12-23"));
        check(TerminalPresentation.preparedChallengeUsable(1000,60999,"2026-12-23","2026-12-23"));
        check(!TerminalPresentation.preparedChallengeUsable(1000,61000,"2026-12-23","2026-12-23"));
        check(!TerminalPresentation.preparedChallengeUsable(1000,999,"2026-12-23","2026-12-23"));
        check(!TerminalPresentation.preparedChallengeUsable(1000,1001,"2026-12-23","2026-12-24"));
        System.out.println("Terminal presentation checks passed: "+checks);
    }
}
