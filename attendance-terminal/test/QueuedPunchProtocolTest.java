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
        KeyGenerator gen=KeyGenerator.getInstance("AES");gen.init(256);SecretKey key=gen.generateKey(),other=gen.generateKey();
        byte[] plain="synthetic signed attendance proof".getBytes(StandardCharsets.UTF_8),sealed=QueueCipher.seal(key,plain),again=QueueCipher.seal(key,plain);
        check(!Arrays.equals(sealed,again));check(Arrays.equals(plain,QueueCipher.open(key,sealed)));check(!Arrays.equals(plain,sealed));
        reject(()->QueueCipher.open(other,sealed));
        byte[] changed=sealed.clone();changed[changed.length-1]^=1;reject(()->QueueCipher.open(key,changed));
        byte[] version=sealed.clone();version[0]=2;reject(()->QueueCipher.open(key,version));
        reject(()->QueueCipher.open(key,Arrays.copyOf(sealed,12)));
        reject(()->QueueCipher.seal(key,new byte[12001]));
        System.out.println("V6.3 queue protocol and encryption checks: "+assertions);
    }
}
