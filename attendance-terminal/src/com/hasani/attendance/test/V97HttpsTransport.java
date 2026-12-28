package com.hasani.attendance.test;
import java.net.URL;
import java.io.*;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

// Lab transport primitive; not connected to capture or production.
final class V97HttpsTransport {
 static JSONObject send(URL endpoint,String terminal,String token,JSONObject request)throws Exception{
  if(!"https".equals(endpoint.getProtocol())||!"/lab/v97/sync".equals(endpoint.getPath())||endpoint.getUserInfo()!=null||endpoint.getQuery()!=null||endpoint.getRef()!=null||!terminal.matches("LAB-(0[1-9]|1[0-2])")||!token.matches("[a-f0-9]{64}"))throw new SecurityException("Invalid lab endpoint or credential");
  byte[] body=request.toString().getBytes(StandardCharsets.UTF_8);
  if(body.length>8192)throw new IOException("Request too large");
  HttpsURLConnection c=(HttpsURLConnection)endpoint.openConnection();
  try{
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
