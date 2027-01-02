package com.hasani.attendance.test;
import java.net.URL;
final class V100SyncPolicyTest {
 static int checks;
 static void check(boolean ok){checks++;if(!ok)throw new AssertionError("V10 sync policy check "+checks);}
 public static void main(String[] args)throws Exception{
  for(String host:new String[]{"10.0.0.1","192.168.1.2","172.16.0.1","172.31.255.254","127.0.0.1"})check(V100SyncPolicy.privateHost(host));
  for(String host:new String[]{"8.8.8.8","172.32.0.1","192.169.0.1","256.0.0.1","010.0.0.1","localhost","example.com","::1"})check(!V100SyncPolicy.privateHost(host));
  check(V100SyncPolicy.endpoint(new URL("https://192.168.1.2:19497/lab/v97/sync")));
  for(String url:new String[]{"http://192.168.1.2:19497/lab/v97/sync","https://192.168.1.2:443/lab/v97/sync","https://192.168.1.2:19497/payroll","https://192.168.1.2:19497/lab/v97/sync?x=1","https://example.com:19497/lab/v97/sync","https://x@192.168.1.2:19497/lab/v97/sync"})check(!V100SyncPolicy.endpoint(new URL(url)));
  String digest="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  check(V100SyncPolicy.receipt("e",digest,"e",digest,"SYNTHETIC_ACK",true));
  check(!V100SyncPolicy.receipt("e",digest,"different",digest,"SYNTHETIC_ACK",true));
  check(!V100SyncPolicy.receipt("e",digest,"e",digest,"SYNTHETIC_ACK",false));
  check(!V100SyncPolicy.receipt("e",digest,"e","bad","SYNTHETIC_ACK",true));
  check(!V100SyncPolicy.receipt("e",digest,"e",digest,"ACK",true));
  check(V100SyncPolicy.delayMillis(0)==2000);
  check(V100SyncPolicy.delayMillis(30)==60000);
  check(V100SyncPolicy.renew(61000,1000));check(!V100SyncPolicy.renew(61001,1000));
  check(V100SyncPolicy.terminal(12).equals("LAB-12"));
  System.out.println("V10 sync policy: "+checks+" assertions passed");
 }
}
