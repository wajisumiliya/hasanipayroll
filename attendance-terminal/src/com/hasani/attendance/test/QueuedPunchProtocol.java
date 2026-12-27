package com.hasani.attendance.test;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Pure protocol helpers: a server-time estimate, not an unauthenticated device wall clock. */
final class QueuedPunchProtocol {
    static final long SYNC_INTERVAL_MS=10000L;
    static final long CAPTURE_WINDOW_MS=90000L;
    static final long CLIENT_CAPTURE_MS=60000L;
    private QueuedPunchProtocol(){}
    static long captureMillis(long serverAt,long receivedElapsed,long verifiedElapsed,String day) {
        if(serverAt<=0||receivedElapsed<0||verifiedElapsed<receivedElapsed||verifiedElapsed-receivedElapsed>=CLIENT_CAPTURE_MS)return -1;
        long delta=verifiedElapsed-receivedElapsed;
        if(serverAt>Long.MAX_VALUE-delta)return -1;
        long value=serverAt+delta;
        return day!=null&&Instant.ofEpochMilli(value).atZone(PunchRules.ZONE).toLocalDate().toString().equals(day)?value:-1;
    }
    static String time(long captureMs){
        return DateTimeFormatter.ofPattern("HH:mm:ss",Locale.ENGLISH).format(Instant.ofEpochMilli(captureMs).atZone(PunchRules.ZONE));
    }
    static byte[] payload(String grant,long captureMs){
        return ("hasani-pilot-queued-v63:"+grant+":"+captureMs).getBytes(StandardCharsets.UTF_8);
    }
    static String tokenFingerprint(String token)throws Exception{
        byte[] bytes=MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
        StringBuilder hex=new StringBuilder(64);
        for(byte b:bytes)hex.append(String.format(Locale.ROOT,"%02x",b&255));
        return hex.toString();
    }
    static boolean receiptMatches(String id,long capture,String day,String action,String time,
                                  String receivedId,long receivedCapture,String receivedDay,String receivedAction,String receivedTime){
        return id!=null&&id.equals(receivedId)&&capture==receivedCapture&&day.equals(receivedDay)&&action.equals(receivedAction)&&time.equals(receivedTime);
    }
    static boolean needsReview(int status){return status==400||status==401||status==403||status==409;}
}
