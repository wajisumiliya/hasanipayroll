package com.hasani.attendance.test;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/** In-memory device acceptance only. Never authorizes a payroll punch or administrator session. */
final class CredentialTrial {
    private byte[] salt, verifier, cardHash;
    private int attempts;
    private long lockedUntil;
    static boolean validPin(char[] pin){
      if(pin==null||pin.length<6||pin.length>8)return false;
      boolean same=true,ascending=true,descending=true;
      for(int i=0;i<pin.length;i++){
        if(pin[i]<'0'||pin[i]>'9')return false;
        if(i>0){same&=pin[i]==pin[0];ascending&=pin[i]==pin[i-1]+1;descending&=pin[i]==pin[i-1]-1;}
      }
      return !same&&!ascending&&!descending;
    }
    boolean configured(){return verifier!=null;}
    boolean cardPaired(){return cardHash!=null;}
    private byte[] derive(char[] pin)throws Exception{
      PBEKeySpec spec=new PBEKeySpec(pin,salt,120000,256);
      try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();}
      finally{spec.clearPassword();}
    }
    void setup(char[] pin)throws Exception{
      if(!validPin(pin))throw new IllegalArgumentException("Use a non-obvious 6–8 digit test PIN.");
      clear();salt=new byte[16];new SecureRandom().nextBytes(salt);
      try{verifier=derive(pin);}catch(Exception e){clear();throw e;}
    }
    boolean locked(long now){return now<lockedUntil;}
    boolean verify(char[] pin,long now)throws Exception{
      if(!configured()||locked(now))return false;
      if(lockedUntil!=0){lockedUntil=0;attempts=0;}
      byte[] candidate=validPin(pin)?derive(pin):null;
      boolean ok=candidate!=null&&MessageDigest.isEqual(candidate,verifier);
      wipe(candidate);if(ok){attempts=0;return true;}
      if(++attempts>=5)lockedUntil=now+300000;
      return false;
    }
    byte[] digest(byte[] uid)throws Exception{
      if(!configured()||uid==null||uid.length<4||uid.length>10)throw new IllegalArgumentException("Unsupported card.");
      MessageDigest d=MessageDigest.getInstance("SHA-256");d.update(salt);return d.digest(uid);
    }
    void pair(byte[] uid)throws Exception{byte[] next=digest(uid);wipe(cardHash);cardHash=next;}
    boolean cardMatches(byte[] uid)throws Exception{if(!cardPaired())return false;byte[] next=digest(uid);try{return MessageDigest.isEqual(next,cardHash);}finally{wipe(next);}}
    static void wipe(byte[] bytes){if(bytes!=null)Arrays.fill(bytes,(byte)0);}
    void clear(){wipe(salt);wipe(verifier);wipe(cardHash);salt=verifier=cardHash=null;attempts=0;lockedUntil=0;}
}
