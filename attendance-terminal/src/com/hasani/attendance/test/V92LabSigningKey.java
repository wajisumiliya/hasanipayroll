package com.hasani.attendance.test;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.security.*;
import java.security.spec.ECGenParameterSpec;
import android.util.Base64;

/** Offline lab only; never reuse pilot credentials. */
final class V92LabSigningKey {
 private static final String ALIAS="hasani_v92_synthetic_signing";
 private static synchronized KeyStore store()throws Exception{
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  if(!ks.containsAlias(ALIAS)){
   KeyPairGenerator g=KeyPairGenerator.getInstance("EC","AndroidKeyStore");
   g.initialize(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_SIGN|KeyProperties.PURPOSE_VERIFY)
    .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1")).setDigests(KeyProperties.DIGEST_SHA256).build());
   g.generateKeyPair();
  }
  return ks;
 }
 String publicKey()throws Exception{return Base64.encodeToString(store().getCertificate(ALIAS).getPublicKey().getEncoded(),Base64.NO_WRAP);}
 String signRecovery(String id,String token,String next)throws Exception{
  if(!id.matches("LAB-(0[1-9]|1[0-2])")||!token.matches("[a-f0-9]{64}")||!next.matches("[a-f0-9]{64}")||token.equals(next))throw new SecurityException("Invalid recovery proof");
  return signPayload("[\"HASANI-V100-RESUME\",\""+id+"\",\""+token+"\",\""+next+"\"]");
 }
 private String signPayload(String payload)throws Exception{
  Signature s=Signature.getInstance("SHA256withECDSA");s.initSign((PrivateKey)store().getKey(ALIAS,null));s.update(payload.getBytes(java.nio.charset.StandardCharsets.UTF_8));
  return Base64.encodeToString(s.sign(),Base64.NO_WRAP);
 }
 String signSynthetic(String id,int slot,String digest)throws Exception{
  if(id==null||!id.matches("LAB-[0-9]{2}")||slot<0||slot>1023||digest==null||!digest.matches("[0-9a-f]{64}"))throw new SecurityException("Invalid synthetic proof");
  String payload="[\"HASANI-V92-LAB\",\""+id+"\","+slot+",\""+digest+"\"]";
  return signPayload(payload);
 }
}
