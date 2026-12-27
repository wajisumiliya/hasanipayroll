package com.hasani.attendance.test;
import java.time.Instant;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import java.util.Arrays;
import java.nio.charset.StandardCharsets;

public final class QueuedPunchProtocolTest {
    static int assertions;
    static void check(boolean value){assertions++;if(!value)throw new AssertionError("check "+assertions);}
    static void reject(Throwing r)throws Exception{assertions++;try{r.run();}catch(Exception expected){return;}throw new AssertionError("accepted invalid ciphertext");}
    interface Throwing{void run()throws Exception;}
    public static void main(String[] args)throws Exception{
        long at=Instant.parse("2026-12-27T00:15:00Z").toEpochMilli();
        check(QueuedPunchProtocol.SYNC_INTERVAL_MS==10000L);
        check(QueuedPunchProtocol.validQueueAction("PENDING REVIEW"));
        check(!QueuedPunchProtocol.validQueueAction("UNKNOWN"));
        check(QueuedPunchProtocol.validOutcome("PENDING REVIEW","PENDING_REVIEW"));
        check(QueuedPunchProtocol.validOutcome("PENDING REVIEW","REVIEWED"));
        check(!QueuedPunchProtocol.validOutcome("PENDING REVIEW","COMMITTED"));
        check(!QueuedPunchProtocol.validOutcome("MAIN IN","PENDING_REVIEW"));
        check(QueuedPunchProtocol.captureMillis(at,1000,1000,"2026-12-27")==at);
        check(QueuedPunchProtocol.captureMillis(at,1000,6000,"2026-12-27")==at+5000);
        check(QueuedPunchProtocol.captureMillis(at,1000,60999,"2026-12-27")==at+59999);
        check(QueuedPunchProtocol.captureMillis(at,1000,61000,"2026-12-27")==-1);
        check(QueuedPunchProtocol.captureMillis(at,1000,999,"2026-12-27")==-1);
        check(QueuedPunchProtocol.captureMillis(at,1000,1001,"2026-12-28")==-1);
        check(QueuedPunchProtocol.captureMillis(0,1000,1000,"2026-12-27")==-1);
        long midnight=Instant.parse("2026-12-27T15:59:59Z").toEpochMilli();
        check(QueuedPunchProtocol.captureMillis(midnight,1000,2000,"2026-12-27")==-1);
        check(QueuedPunchProtocol.time(at+5000).equals("08:15:05"));
        check(new String(QueuedPunchProtocol.payload("test-grant",at),StandardCharsets.UTF_8).equals("hasani-pilot-queued-v63:test-grant:"+at));
        check(QueuedPunchProtocol.tokenFingerprint("abc").equals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"));
        check(QueuedPunchProtocol.receiptMatches("a",at,"2026-12-27","MAIN IN","08:15:00","a",at,"2026-12-27","MAIN IN","08:15:00"));
        check(!QueuedPunchProtocol.receiptMatches("a",at,"2026-12-27","MAIN IN","08:15:00","b",at,"2026-12-27","MAIN IN","08:15:00"));
        check(!QueuedPunchProtocol.receiptMatches("a",at,"2026-12-27","MAIN IN","08:15:00","a",at+1,"2026-12-27","MAIN IN","08:15:00"));
        check(!QueuedPunchProtocol.receiptMatches("a",at,"2026-12-27","MAIN IN","08:15:00","a",at,"2026-12-27","MAIN OUT","08:15:00"));
        check(!QueuedPunchProtocol.receiptMatches("a",at,"2026-12-27","MAIN IN","08:15:00","a",at,"2026-12-27","MAIN IN","08:15:01"));
        check(QueuedPunchProtocol.needsReview(409));check(QueuedPunchProtocol.needsReview(403));check(!QueuedPunchProtocol.needsReview(503));check(!QueuedPunchProtocol.needsReview(429));
        String date="2026-12-27",grant="test-prefetched-grant";
        check(QueuedPunchProtocol.readyForPrompt(grant,at,1000,2000,2000,date,date));
        check(QueuedPunchProtocol.readyForPrompt(grant,at,1000,2000,50999,date,date));
        check(!QueuedPunchProtocol.readyForPrompt(grant,at,1000,2000,51000,date,date));
        check(!QueuedPunchProtocol.readyForPrompt("",at,1000,2000,2000,date,date));
        check(!QueuedPunchProtocol.readyForPrompt(null,at,1000,2000,2000,date,date));
        check(!QueuedPunchProtocol.readyForPrompt(grant,at,1000,2000,1999,date,date));
        check(!QueuedPunchProtocol.readyForPrompt(grant,at,1000,21001,21001,date,date));
        check(!QueuedPunchProtocol.readyForPrompt(grant,at,2000,1000,2000,date,date));
        check(!QueuedPunchProtocol.readyForPrompt(grant,at,1000,2000,2000,date,"2026-12-28"));
        check(!QueuedPunchProtocol.readyForPrompt(grant,0,1000,2000,2000,date,date));
        check(!QueuedPunchProtocol.readyForPrompt(grant,midnight,1000,2000,2000,date,date));
        check(!QueuedPunchProtocol.readyForPrompt(grant,at,1000,2000,Long.MAX_VALUE,date,date));
        check(QueuedPunchProtocol.PREFETCH_REFRESH_MS<QueuedPunchProtocol.CLIENT_CAPTURE_MS-QueuedPunchProtocol.PROMPT_RESERVE_MS);
        check(QueuedPunchProtocol.PREFETCH_RETRY_MS<QueuedPunchProtocol.PREFETCH_REFRESH_MS);
        check(QueuedPunchProtocol.POST_PUNCH_PREFETCH_MS==30000);
        check(QueuedPunchProtocol.cooldownSeconds(31000,1000)==30);
        check(QueuedPunchProtocol.cooldownSeconds(31000,1001)==30);
        check(QueuedPunchProtocol.cooldownSeconds(31000,2000)==29);
        check(QueuedPunchProtocol.cooldownSeconds(31000,30999)==1);
        check(QueuedPunchProtocol.cooldownSeconds(31000,31000)==0);
        check(QueuedPunchProtocol.cooldownSeconds(0,1000)==0);
        check(QueuedPunchProtocol.cooldownSeconds(999999,1000)==30);
        KeyGenerator gen=KeyGenerator.getInstance("AES");gen.init(256);SecretKey key=gen.generateKey(),other=gen.generateKey();
        byte[] plain="synthetic signed attendance proof".getBytes(StandardCharsets.UTF_8),sealed=QueueCipher.seal(key,plain),again=QueueCipher.seal(key,plain);
        check(!Arrays.equals(sealed,again));check(Arrays.equals(plain,QueueCipher.open(key,sealed)));check(!Arrays.equals(plain,sealed));
        reject(()->QueueCipher.open(other,sealed));
        byte[] changed=sealed.clone();changed[changed.length-1]^=1;reject(()->QueueCipher.open(key,changed));
        byte[] version=sealed.clone();version[0]=2;reject(()->QueueCipher.open(key,version));
        reject(()->QueueCipher.open(key,Arrays.copyOf(sealed,12)));
        reject(()->QueueCipher.seal(key,new byte[12001]));
        System.out.println("V6.5.2 queue readiness, protocol and encryption checks: "+assertions);
    }
}


