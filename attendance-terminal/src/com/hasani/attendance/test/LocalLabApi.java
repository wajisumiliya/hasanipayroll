package com.hasani.attendance.test;
import org.json.JSONObject;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;
import java.net.URL;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.UUID;

/** Only private local test endpoints with explicit certificate pin. No production API access. */
final class LocalLabApi {
 static boolean localUrl(String s){
  if(s==null||!s.matches("https://[0-9]{1,3}(\\.[0-9]{1,3}){3}:8766"))return false;
  String[] a=s.substring(8,s.length()-5).split("\\.");
  int[] x=new int[4];
  try{for(int i=0;i<4;i++){x[i]=Integer.parseInt(a[i]);if(x[i]>255||!a[i].equals(Integer.toString(x[i])))return false;}}catch(Exception e){return false;}
  return x[0]==10||x[0]==172&&x[1]>=16&&x[1]<=31||x[0]==192&&x[1]==168;
 }
 static byte[] fingerprint(String s){
  if(s==null||!s.matches("[0-9a-fA-F]{64}"))throw new IllegalArgumentException("Enter the 64-character certificate fingerprint.");
  byte[] b=new byte[32];for(int i=0;i<32;i++)b[i]=(byte)Integer.parseInt(s.substring(i*2,i*2+2),16);return b;
 }
 static String cardHex(byte[] data){if(data==null||data.length<4||data.length>10)throw new IllegalArgumentException("Unsupported test card.");StringBuilder b=new StringBuilder();for(byte v:data)b.append(String.format(Locale.ROOT,"%02X",v&255));return b.toString();}
 static JSONObject punch(String base,String fingerprint,String token,String employee,String pin,String method,String card,String kind)throws Exception{
  if(!localUrl(base)||token==null||!token.matches("[A-Za-z0-9_-]{32}")||employee==null||!employee.matches("TEST-[A-Z0-9-]{1,25}")||pin==null||!pin.matches("[0-9]{6,8}"))throw new IllegalArgumentException("Check the PC connection, TEST employee ID and PIN.");
  final byte[] expected=fingerprint(fingerprint);
  X509TrustManager trust=new X509TrustManager(){
   public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
   public void checkClientTrusted(X509Certificate[] c,String a)throws CertificateException{throw new CertificateException("Client cert not accepted");}
   public void checkServerTrusted(X509Certificate[] c,String a)throws CertificateException{
    if(c==null||c.length!=1)throw new CertificateException("Unexpected certificate chain");
    c[0].checkValidity();
    try{if(!MessageDigest.isEqual(expected,MessageDigest.getInstance("SHA-256").digest(c[0].getEncoded())))throw new CertificateException("PC certificate fingerprint mismatch");}
    catch(CertificateException e){throw e;}catch(Exception e){throw new CertificateException("Certificate check failed",e);}
   }
  };
  SSLContext ctx=SSLContext.getInstance("TLS");ctx.init(null,new TrustManager[]{trust},null);
  HttpsURLConnection c=(HttpsURLConnection)new URL(base+"/api/test/punch").openConnection();
  try{
   c.setSSLSocketFactory(ctx.getSocketFactory()); // Default hostname verifier remains active; certificate contains PC IP SAN.
   c.setInstanceFollowRedirects(false);c.setConnectTimeout(6000);c.setReadTimeout(8000);c.setUseCaches(false);
   c.setRequestMethod("POST");c.setRequestProperty("Authorization","Bearer "+token);c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Accept","application/json");c.setDoOutput(true);
   JSONObject body=new JSONObject().put("employee",employee).put("pin",pin).put("method",method).put("card",card).put("kind",kind).put("request",UUID.randomUUID().toString());
   byte[] data=body.toString().getBytes(StandardCharsets.UTF_8);c.setFixedLengthStreamingMode(data.length);try(java.io.OutputStream o=c.getOutputStream()){o.write(data);}finally{java.util.Arrays.fill(data,(byte)0);}
   int code=c.getResponseCode();try(InputStream in=code==200?c.getInputStream():c.getErrorStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
    if(in==null)throw new IllegalStateException("Local PC rejected request.");byte[] buf=new byte[1024];for(int n;(n=in.read(buf))!=-1;){if(out.size()+n>8192)throw new IllegalStateException("Unexpected response.");out.write(buf,0,n);}
    JSONObject r=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));if(code!=200){String m=r.optString("message","Test punch rejected.");throw new IllegalStateException(m.length()<=160?m:"Test punch rejected.");}
    if(!r.optBoolean("ok")||!r.optBoolean("testOnly")||r.optBoolean("payrollSaved",true)||!employee.equals(r.optString("employee")))throw new IllegalStateException("Unexpected response; check PC records.");
    return r;
   }
  }finally{c.disconnect();}
 }
}
