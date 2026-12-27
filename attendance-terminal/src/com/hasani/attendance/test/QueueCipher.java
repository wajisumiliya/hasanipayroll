package com.hasani.attendance.test;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Versioned authenticated encryption. The Android caller supplies a non-exportable Keystore AES key. */
final class QueueCipher {
    private static final byte[] AAD="Hasani-HED2073-V63-queue-v1".getBytes(StandardCharsets.UTF_8);
    private QueueCipher(){}
    static byte[] seal(SecretKey key,byte[] plaintext)throws Exception{
        if(plaintext.length<1||plaintext.length>12000)throw new SecurityException("Queue payload size");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key);cipher.updateAAD(AAD);
        byte[] iv=cipher.getIV(),encrypted=cipher.doFinal(plaintext);
        if(iv.length!=12)throw new SecurityException("Invalid queue IV");
        byte[] out=new byte[1+iv.length+encrypted.length];out[0]=1;
        System.arraycopy(iv,0,out,1,iv.length);System.arraycopy(encrypted,0,out,13,encrypted.length);
        return out;
    }
    static byte[] open(SecretKey key,byte[] ciphertext)throws Exception{
        if(ciphertext.length<30||ciphertext.length>12029||ciphertext[0]!=1)throw new SecurityException("Invalid encrypted queue");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Arrays.copyOfRange(ciphertext,1,13)));
        cipher.updateAAD(AAD);return cipher.doFinal(ciphertext,13,ciphertext.length-13);
    }
}
