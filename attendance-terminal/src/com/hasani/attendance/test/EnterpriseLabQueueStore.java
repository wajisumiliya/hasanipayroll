package com.hasani.attendance.test;
import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.*;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.Arrays;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Separate encrypted synthetic acceptance journal; never reads the signed pilot queue. */
final class EnterpriseLabQueueStore {
    private static final String ALIAS="hasani_as608_synthetic_lab_v7";
    private static final Object LOCK=new Object();
    private final File base;private final AtomicFile file;
    EnterpriseLabQueueStore(Context context){base=new File(context.getNoBackupFilesDir(),"as608-synthetic-v7.bin");file=new AtomicFile(base);}
    private boolean exists(){return base.exists()||new File(base.getPath()+".bak").exists()||new File(base.getPath()+".new").exists();}
    private SecretKey key(boolean create)throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);java.security.Key k=ks.getKey(ALIAS,null);
        if(k instanceof SecretKey)return (SecretKey)k;
        if(!create||k!=null)throw new SecurityException("Lab key unavailable; preserve journal");
        KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).setRandomizedEncryptionRequired(true).setUserAuthenticationRequired(false).build());
        return g.generateKey();
    }
    private EnterpriseLabQueue read()throws Exception{
        if(!exists())return new EnterpriseLabQueue();
        byte[] plain=EnterpriseLabQueue.open(key(false),file.readFully());try{return EnterpriseLabQueue.decode(plain);}finally{Arrays.fill(plain,(byte)0);}
    }
    static final class Result{final String action;final int count,first,second;long remainingBreakMillis=-1;int boundTerminal;Result(String action,EnterpriseLabQueue q){this.action=action;count=q.size();first=q.count(0);second=q.count(1);}}
    Result capture(int label,long time)throws Exception{synchronized(LOCK){
        EnterpriseLabQueue q=read();EnterpriseLabQueue.Event event=q.capture(label,time);
        byte[] plain=q.encode(),encrypted;try{encrypted=EnterpriseLabQueue.seal(key(!exists()),plain);}finally{Arrays.fill(plain,(byte)0);}
        FileOutputStream stream=file.startWrite();try{stream.write(encrypted);stream.getFD().sync();file.finishWrite(stream);}catch(Exception e){file.failWrite(stream);throw e;}
        if(!MessageDigest.isEqual(encrypted,file.readFully()))throw new IOException("Lab write not verified");
        return new Result(event.action,q);
    }}
    Result status()throws Exception{synchronized(LOCK){return new Result("",read());}}
    void reset()throws Exception{synchronized(LOCK){file.delete();if(exists())throw new IOException("Lab journal reset not verified");}}
}
