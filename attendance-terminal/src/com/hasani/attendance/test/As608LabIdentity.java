package com.hasani.attendance.test;

import java.util.HashMap;
import java.util.Map;

/** Synthetic labels only. Never represents payroll identities or stores template data. */
final class As608LabIdentity {
    static final long REPEAT_MS=30_000;
    static final String[] LABELS={"TEST-001 / RIGHT MAIN","TEST-001 / LEFT BREAK","TEST-002 / RIGHT MAIN","TEST-002 / LEFT BREAK"};
    private final Map<Integer,Integer> registered=new HashMap<>();
    private final Map<Integer,Long> lastCapture=new HashMap<>();
    static int slotFor(int capacity,int label){
        if(capacity<4||capacity>As608Protocol.MAX_CAPACITY||label<0||label>=LABELS.length)
            throw new IllegalArgumentException("Reader requires four test slots.");
        return capacity-4+label;
    }
    synchronized void verifiedEnrollment(int capacity,int label){registered.put(slotFor(capacity,label),label);}
    synchronized int labelFor(int slot){Integer label=registered.get(slot);return label==null?-1:label;}
    synchronized boolean allowTestCapture(int label,long now){
        if(label<0||label>=LABELS.length||now<0)return false;
        int employee=label/2;Long prior=lastCapture.get(employee);
        if(prior!=null&&(now<prior||now-prior<REPEAT_MS))return false;
        lastCapture.put(employee,now);return true;
    }
    synchronized void clear(){registered.clear();lastCapture.clear();}
}

