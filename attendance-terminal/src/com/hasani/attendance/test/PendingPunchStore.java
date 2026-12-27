package com.hasani.attendance.test;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** One unresolved signed HED2073 event. Atomic durable writes, encrypted by Android Keystore. */
final class PendingPunchStore {
    private static final String ALIAS="hasani_pilot_queue_aes_v63";
    private static final Object LOCK=new Object();
    private final AtomicFile file;
    private final File base;
    PendingPunchStore(Context context){base=new File(context.getNoBackupFilesDir(),"hasani-pending-punch-v63.bin");file=new AtomicFile(base);}
    // AtomicFile.exists() is hidden from the public SDK. Treat a legacy backup
    // or interrupted new-file write as pending too, so recovery never silently
    // overwrites a possibly durable proof.
    private boolean existsOnDisk(){
        return base.exists()||new File(base.getPath()+".bak").exists()||new File(base.getPath()+".new").exists();
    }
    static final class Entry {
        final String grant,id,signature,tokenHash,day,action,time;
        final long captureMs;
        final boolean review;
        Entry(String grant,String id,String signature,String tokenHash,String day,String action,long captureMs,boolean review){
            if(grant==null||grant.length()<10||grant.length()>4096||id==null||!id.matches("[-_a-zA-Z0-9]{32}")||
                signature==null||signature.isEmpty()||signature.length()>512||tokenHash==null||!tokenHash.matches("[a-f0-9]{64}")||
                day==null||!day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")||PunchRules.bit(action)==0||captureMs<=0||
                !java.time.Instant.ofEpochMilli(captureMs).atZone(PunchRules.ZONE).toLocalDate().toString().equals(day))throw new SecurityException("Invalid pending record");
            this.grant=grant;this.id=id;this.signature=signature;this.tokenHash=tokenHash;this.day=day;this.action=action;
            this.captureMs=captureMs;this.time=QueuedPunchProtocol.time(captureMs);this.review=review;
        }
        JSONObject proof()throws Exception{return new JSONObject().put("grant",grant).put("captureMs",captureMs).put("signature",signature);}
        JSONObject json()throws Exception{return proof().put("grantId",id).put("tokenHash",tokenHash).put("date",day).put("action",action).put("review",review);}
        Entry reviewed(){return new Entry(grant,id,signature,tokenHash,day,action,captureMs,true);}
        boolean matches(JSONObject receipt){
            return receipt.optBoolean("ok")&&"HED2073".equals(receipt.optString("employeeId"))&&
              ("COMMITTED".equals(receipt.optString("outcome"))||"REVIEWED".equals(receipt.optString("outcome")))&&
              QueuedPunchProtocol.receiptMatches(id,captureMs,day,action,time,receipt.optString("grantId"),receipt.optLong("captureMs",-1),
                receipt.optString("date"),receipt.optString("action"),receipt.optString("time"));
        }
    }
    boolean hasPending(){synchronized(LOCK){return existsOnDisk();}}
    private SecretKey key(boolean create)throws Exception{
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
        java.security.Key existing=store.getKey(ALIAS,null);
        if(existing instanceof SecretKey)return (SecretKey)existing;
        if(!create||existing!=null)throw new SecurityException("Pending encryption key unavailable; preserve local data");
        KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).setRandomizedEncryptionRequired(true).setUserAuthenticationRequired(false).build());
        return generator.generateKey();
    }
    void prepare()throws Exception{synchronized(LOCK){key(!existsOnDisk());}}
    Entry read()throws Exception{
        synchronized(LOCK){
            if(!existsOnDisk())return null;
            byte[] plaintext=QueueCipher.open(key(false),file.readFully());
            try{
                JSONObject j=new JSONObject(new String(plaintext,StandardCharsets.UTF_8));
                return new Entry(j.getString("grant"),j.getString("grantId"),j.getString("signature"),j.getString("tokenHash"),
                    j.getString("date"),j.getString("action"),j.getLong("captureMs"),j.getBoolean("review"));
            }finally{java.util.Arrays.fill(plaintext,(byte)0);}
        }
    }
    private void write(Entry entry,boolean create)throws Exception{
        byte[] plain=entry.json().toString().getBytes(StandardCharsets.UTF_8);
        byte[] encrypted;
        try{encrypted=QueueCipher.seal(key(create),plain);}finally{java.util.Arrays.fill(plain,(byte)0);}
        FileOutputStream stream=file.startWrite();
        try{stream.write(encrypted);stream.getFD().sync();file.finishWrite(stream);}
        catch(Exception ex){file.failWrite(stream);throw ex;}
        if(!MessageDigest.isEqual(encrypted,file.readFully()))throw new java.io.IOException("Pending queue write not verified");
    }
    void save(Entry entry)throws Exception{synchronized(LOCK){if(existsOnDisk())throw new SecurityException("One punch is already pending");write(entry,true);}}
    void markReview(Entry expected)throws Exception{
        synchronized(LOCK){Entry current=read();if(current!=null&&current.id.equals(expected.id)&&!current.review)write(current.reviewed(),false);}
    }
    void clearConfirmed(Entry expected,JSONObject receipt)throws Exception{
        synchronized(LOCK){
            if(!expected.matches(receipt))throw new SecurityException("Mismatched payroll receipt");
            Entry current=read();
            if(current==null)return; // another authenticated consumer already cleared it
            if(!current.id.equals(expected.id)||current.captureMs!=expected.captureMs||!current.grant.equals(expected.grant))throw new SecurityException("Pending record changed");
            file.delete();if(existsOnDisk())throw new java.io.IOException("Could not clear confirmed queue");
        }
    }
}
