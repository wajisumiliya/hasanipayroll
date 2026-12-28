package com.hasani.attendance.test;

/** Offline synthetic-only readiness checks. Never authorizes production attendance. */
final class V95LabReadiness {
    private V95LabReadiness(){}
    static boolean assigned(int terminal){return terminal>=1&&terminal<=12;}
    static boolean canAssign(boolean journalReady,int boundTerminal,int requested){
        return journalReady&&assigned(requested)&&(boundTerminal==0||boundTerminal==requested);
    }
    static String blocker(boolean readerVerified,boolean journalReady,int terminal,int boundTerminal,int count,int verifiedPairs){
        if(!journalReady)return "Encrypted journal not verified";
        if(!assigned(terminal))return "Assign a synthetic terminal (01–12)";
        if(boundTerminal!=0&&boundTerminal!=terminal)return "Journal belongs to a different terminal";
        if(count>=EnterpriseLabQueue.LIMIT)return "Encrypted journal full; retain pending events";
        if(!readerVerified)return "Check AS608 reader";
        if(verifiedPairs<1)return "Verify both thumbs of at least one synthetic volunteer";
        return "";
    }
    static boolean verifiedPair(As608LabIdentity identity,int capacity,int employee){
        if(identity==null||capacity<4||capacity>As608Protocol.MAX_CAPACITY||employee<0||employee>1)return false;
        int right=employee*2,left=right+1;
        return identity.labelFor(As608LabIdentity.slotFor(capacity,right))==right
            &&identity.labelFor(As608LabIdentity.slotFor(capacity,left))==left;
    }
}
