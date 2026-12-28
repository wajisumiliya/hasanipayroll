package com.hasani.attendance.test;
import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.*;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

/** Rehearsal storage only; no production capture or upload caller. */
final class V93SignedStore {
 private static final Object LOCK=new Object();
 private static final String ALIAS="hasani_v93_signed_queue";
 private static final byte[] AAD="HASANI-V93-SIGNED-QUEUE".getBytes(java.nio.charset.StandardCharsets.UTF_8);
 private static final int MAX=262144;
 private final AtomicFile file;
 private final File base;
 V93SignedStore(Context c){base=new File(c.getNoBackupFilesDir(),"v93-signed-queue.bin");file=new AtomicFile(base);}
 private boolean exists(){return base.exists()||new File(base+".bak").exists()||new File(base+".new").exists();}
 private SecretKey key(boolean create)throws Exception{
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  java.security.Key k=ks.getKey(ALIAS,null);
  if(k instanceof SecretKey)return (SecretKey)k;
  if(k!=null||!create)throw new SecurityException("Journal key unavailable");
  KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");
  g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).setRandomizedEncryptionRequired(true).build());
  return g.generateKey();
 }
 byte[] read()throws Exception{synchronized(LOCK){
  if(!exists())return new byte[0];
  byte[] b=file.readFully();
  if(b.length<29||b.length>MAX+29||b[0]!=1)throw new IOException("Invalid journal");
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Arrays.copyOfRange(b,1,13)));c.updateAAD(AAD);
  return c.doFinal(b,13,b.length-13);
 }}
 // Compare-and-replace avoids silently overwriting concurrent changes.
 void replace(byte[] expected,byte[] next)throws Exception{synchronized(LOCK){
  if(expected==null||next==null||next.length>MAX)throw new IOException("Invalid journal payload");
  byte[] current=read();
  try{if(!java.security.MessageDigest.isEqual(current,expected))throw new IOException("Journal changed");}finally{Arrays.fill(current,(byte)0);}
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key(!exists()));c.updateAAD(AAD);
  byte[] iv=c.getIV();if(iv.length!=12)throw new SecurityException("Invalid IV");
  byte[] enc=c.doFinal(next);
  FileOutputStream out=file.startWrite();
  try{out.write(1);out.write(iv);out.write(enc);out.getFD().sync();file.finishWrite(out);}catch(Exception e){file.failWrite(out);throw e;}
  byte[] verified=read();try{if(!java.security.MessageDigest.isEqual(verified,next))throw new IOException("Journal verification failed");}finally{Arrays.fill(verified,(byte)0);}
 }}
}
