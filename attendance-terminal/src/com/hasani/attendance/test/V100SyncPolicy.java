package com.hasani.attendance.test;

import java.net.URL;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;

/** Pure policy shared by Android and the regression harness. */
final class V100SyncPolicy {
 static boolean privateHost(String host){
  if(host==null||!host.matches("(0|[1-9][0-9]{0,2})(\\.(0|[1-9][0-9]{0,2})){3}"))return false;
  String[] split=host.split("\\.");int[] n=new int[4];
  for(int i=0;i<4;i++){n[i]=Integer.parseInt(split[i]);if(n[i]>255)return false;}
  return n[0]==10||n[0]==127||n[0]==192&&n[1]==168||n[0]==172&&n[1]>=16&&n[1]<=31;
 }
 static boolean endpoint(URL u){return u!=null&&"https".equals(u.getProtocol())&&privateHost(u.getHost())&&u.getPort()==19497&&"/lab/v97/sync".equals(u.getPath())&&u.getUserInfo()==null&&u.getQuery()==null&&u.getRef()==null;}
 static boolean token(String s){return s!=null&&s.matches("[a-f0-9]{64}");}
 static String terminal(int n){if(n<1||n>12)throw new IllegalArgumentException("Invalid lab terminal");return String.format(java.util.Locale.US,"LAB-%02d",n);}
 static boolean receipt(String expectedId,String expectedDigest,String id,String digest,String status,boolean payrollFalse){
  return expectedId!=null&&!expectedId.isEmpty()&&token(expectedDigest)&&expectedId.equals(id)&&expectedDigest.equals(digest)&&"SYNTHETIC_ACK".equals(status)&&payrollFalse;
 }
 static long delayMillis(int failures){return Math.min(60000L,2000L<<Math.min(5,Math.max(0,failures)));}
 static boolean renew(long expiry,long now){return expiry-now<=60000L;}
}
