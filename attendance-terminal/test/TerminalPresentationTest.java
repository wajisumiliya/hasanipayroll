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
        System.out.println("Terminal presentation checks passed: "+checks);
    }
}
