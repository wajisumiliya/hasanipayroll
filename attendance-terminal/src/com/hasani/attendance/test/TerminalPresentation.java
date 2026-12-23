package com.hasani.attendance.test;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** Display-only helpers. Never determine server authorization or synthesize a punch. */
final class TerminalPresentation {
    private TerminalPresentation() {}
    /** Ephemeral cache only; server revalidates date, action and expiry after signature. */
    static boolean preparedChallengeUsable(long requestedAt,long now,String day,String today){
        return now>=requestedAt && now-requestedAt<40000 && day!=null && day.equals(today);
    }
    static boolean tabletLayout(int widthDp,int heightDp) {
        return widthDp>=640 && heightDp>=360 && widthDp>heightDp;
    }
    static int tabletHeroHeight(int heightDp) {
        return Math.max(210,Math.min(460,(heightDp*62)/100));
    }
    static String displayClock(java.time.LocalTime time) {
        return time.format(java.time.format.DateTimeFormatter.ofPattern("HH:mm:ss",java.util.Locale.ENGLISH));
    }
    /** Display server-confirmed seconds without rounding or inventing them. */
    static String recordedClock(String stamp) {
        return hasTime(stamp) && stamp.length()>=8 ? stamp.substring(0,8) : "—";
    }
    static boolean hasTime(String value) {
        return value != null && value.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9](?:[.][0-9]+)?)?");
    }
    static boolean eligible(String action, boolean ready, boolean fresh, List<String> choices) {
        return ready && fresh && PunchRules.bit(action) != 0 && choices != null && choices.contains(action);
    }
    static String timeline(String[] punches) {
        String[] labels={"Main IN","Main OUT","Morning break start","Morning break end",
                "Afternoon break start","Afternoon break end","Evening break start","Evening break end"};
        List<Integer> order=new ArrayList<>();
        if(punches!=null)for(int i=0;i<Math.min(punches.length,8);i++)if(hasTime(punches[i]))order.add(i);
        order.sort(Comparator.comparing(i->punches[i]));
        StringBuilder text=new StringBuilder();
        for(int i:order){
            if(text.length()>0)text.append("\n");
            text.append(punches[i].substring(0,5)).append("  ✓  ").append(labels[i]);
        }
        return text.length()==0?"No recorded punches today.":text.toString();
    }
}
