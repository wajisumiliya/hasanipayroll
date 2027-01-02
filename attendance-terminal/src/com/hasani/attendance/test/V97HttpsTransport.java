package com.hasani.attendance.test;
import java.net.URL;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.*;
import javax.net.ssl.*;
import org.json.JSONObject;

// Explicitly provisioned leaf certificate pin and IP SAN, private lab LAN only.
// No default trust override, global hostname bypass, redirect or production URL.
final class V97HttpsTransport {
 static JSONObject send(URL endpoint,String terminal,String token,String pin,JSONObject request)throws Exception{
  if(!V100SyncPolicy.endpoint(endpoint)||terminal==null||!terminal.matches("LAB-(0[1-9]|1[0-2])")||!V100SyncPolicy.token(token)||!V100SyncPolicy.token(pin))throw new SecurityException("Invalid lab endpoint or credential");
  final byte[] expected=new byte[32];for(int i=0;i<32;i++)expected[i]=(byte)Integer.parseInt(pin.substring(i*2,i*2+2),16);
  X509TrustManager trust=new X509TrustManager(){
   public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
   public void checkClientTrusted(X509Certificate[] chain,String type)throws CertificateException{throw new CertificateException("Client trust unsupported");}
   public void checkServerTrusted(X509Certificate[] chain,String type)throws CertificateException{
    if(chain==null||chain.length==0)throw new CertificateException("Missing peer certificate");
    chain[0].checkValidity();
    try{if(!MessageDigest.isEqual(expected,MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded())))throw new CertificateException("Lab certificate pin mismatch");}
    catch(GeneralSecurityException e){throw new CertificateException("Lab certificate rejected",e);}
   }
  };
  SSLContext tls=SSLContext.getInstance("TLS");tls.init(null,new TrustManager[]{trust},new SecureRandom());
  byte[] body=request.toString().getBytes(StandardCharsets.UTF_8);
  if(body.length>8192)throw new IOException("Request too large");
  HttpsURLConnection c=(HttpsURLConnection)endpoint.openConnection(java.net.Proxy.NO_PROXY);
  try{
   c.setSSLSocketFactory(tls.getSocketFactory()); // keep platform hostname verification
   c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(5000);
   c.setRequestMethod("POST");c.setDoOutput(true);c.setFixedLengthStreamingMode(body.length);
   c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Authorization","Bearer "+token);c.setRequestProperty("X-Lab-Terminal",terminal);
   try(OutputStream out=c.getOutputStream()){out.write(body);}
   if(c.getResponseCode()!=200)throw new IOException("Lab synchronization rejected");
   try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
    byte[] buffer=new byte[1024];int n;while((n=in.read(buffer))!=-1){if(out.size()+n>8192)throw new IOException("Response too large");out.write(buffer,0,n);}
    return new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
   }
  }finally{c.disconnect();}
 }
}
