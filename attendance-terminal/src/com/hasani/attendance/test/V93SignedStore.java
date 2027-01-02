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
 private final String alias;
 private final byte[] aad;
 private static final int MAX=262144;
 private final AtomicFile file;
 private final File base;
 V93SignedStore(Context c){this(c,"v93-signed-queue.bin","hasani_v93_signed_queue","HASANI-V93-SIGNED-QUEUE");}
 V93SignedStore(Context c,String name,String keyAlias,String domain){base=new File(c.getNoBackupFilesDir(),name);file=new AtomicFile(base);alias=keyAlias;aad=domain.getBytes(java.nio.charset.StandardCharsets.UTF_8);}
 private boolean exists(){return base.exists()||new File(base+".bak").exists()||new File(base+".new").exists();}
 private SecretKey key(boolean create)throws Exception{
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  java.security.Key k=ks.getKey(alias,null);
  if(k instanceof SecretKey)return (SecretKey)k;
  if(k!=null||!create)throw new SecurityException("Journal key unavailable");
  KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");
  g.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).setRandomizedEncryptionRequired(true).build());
  return g.generateKey();
 }
 byte[] read()throws Exception{synchronized(LOCK){
  if(!exists())return new byte[0];
  byte[] b=file.readFully();
  if(b.length<29||b.length>MAX+29||b[0]!=1)throw new IOException("Invalid journal");
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Arrays.copyOfRange(b,1,13)));c.updateAAD(aad);
  return c.doFinal(b,13,b.length-13);
 }}
 // Compare-and-replace avoids silently overwriting concurrent changes.
 void replace(byte[] expected,byte[] next)throws Exception{synchronized(LOCK){
  if(expected==null||next==null||next.length>MAX)throw new IOException("Invalid journal payload");
  byte[] current=read();
  try{if(!java.security.MessageDigest.isEqual(current,expected))throw new IOException("Journal changed");}finally{Arrays.fill(current,(byte)0);}
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key(!exists()));c.updateAAD(aad);
  byte[] iv=c.getIV();if(iv.length!=12)throw new SecurityException("Invalid IV");
  byte[] enc=c.doFinal(next);
  FileOutputStream out=file.startWrite();
  try{out.write(1);out.write(iv);out.write(enc);out.getFD().sync();file.finishWrite(out);}catch(Exception e){file.failWrite(out);throw e;}
  byte[] verified=read();try{if(!java.security.MessageDigest.isEqual(verified,next))throw new IOException("Journal verification failed");}finally{Arrays.fill(verified,(byte)0);}
 }}
}
