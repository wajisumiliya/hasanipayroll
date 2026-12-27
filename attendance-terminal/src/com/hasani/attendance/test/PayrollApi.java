package com.hasani.attendance.test;

import org.json.JSONObject;
import org.json.JSONArray;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.YearMonth;

final class PayrollApi {
    static final String BASE="https://hasaniworkhub.onrender.com";
    static final String EMPLOYEE="HED2073";
    interface Transport { JSONObject request(String path,String token,JSONObject body) throws Exception; }
    private final Transport transport;
    PayrollApi(){this(PayrollApi::https);}
    PayrollApi(Transport transport){this.transport=transport;}
    static final class Failure extends Exception{
      final int code;
      Failure(int code,String safe){super(safe);this.code=code;}
    }
    static final class Session {
      final String token,name;
      Session(String token,String name){this.token=token;this.name=name;}
    }
    private static void checkOwner(JSONObject u) throws Failure {
      if(u==null||!"employee".equalsIgnoreCase(u.optString("role"))||!EMPLOYEE.equalsIgnoreCase(u.optString("employeeId"))||!u.optBoolean("isActive",false)||u.optBoolean("isReviewer",false)||u.optBoolean("mustChangePassword",false))
        throw new Failure(403,"This pilot accepts only the active HED2073 employee account.");
    }
    Session login(String username,String password) throws Exception {
      JSONObject b=new JSONObject();b.put("username",username);b.put("password",password);
      JSONObject response=transport.request("/api/auth/login",null,b);
      if(response.optBoolean("requiresPasswordChange")||response.optBoolean("firstLogin")||response.optBoolean("requiresOtp"))throw new Failure(403,"Complete your required sign-in steps using the existing Payroll app first.");
      if(!response.optBoolean("ok"))throw new Failure(401,"Payroll sign-in was not accepted.");
      checkOwner(response.optJSONObject("user"));
      String token=response.optString("accessToken");if(token.isEmpty()||token.length()>16000)throw new Failure(401,"Payroll session was not returned.");
      JSONObject me=transport.request("/api/auth/me",token,null);
      if(!me.optBoolean("ok"))throw new Failure(401,"Payroll session could not be verified.");
      JSONObject user=me.optJSONObject("user");checkOwner(user);
      return new Session(token,user.optString("displayName",EMPLOYEE));
    }
    JSONArray attendance(Session session,YearMonth month) throws Exception {
      JSONObject data=transport.request("/api/attendance/employee-month?employee_id="+EMPLOYEE+"&year="+month.getYear()+"&month="+month.getMonthValue(),session.token,null);
      if(!data.optBoolean("ok"))throw new Failure(503,"Payroll attendance could not be loaded.");
      JSONArray rows=data.optJSONArray("attendance");
      if(rows==null||rows.length()>31)throw new Failure(503,"Unexpected payroll attendance response.");
      for(int i=0;i<rows.length();i++){
        JSONObject row=rows.optJSONObject(i);if(row==null||!EMPLOYEE.equalsIgnoreCase(row.optString("employee_id"))||!row.optString("attendance_date").startsWith(month.toString()+"-"))
          throw new Failure(403,"Unexpected attendance identity or period; nothing displayed.");
      }
      return rows;
    }
    static JSONObject https(String path,String token,JSONObject body) throws Exception {
      if(!path.startsWith("/api/"))throw new IllegalArgumentException("Invalid API path");
      HttpsURLConnection c=(HttpsURLConnection)new URL(BASE+path).openConnection();
      try{
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(20000);c.setReadTimeout(30000);c.setUseCaches(false);
        c.setRequestProperty("Accept","application/json");
        c.setRequestProperty("Cache-Control","no-store");
        if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
        c.setRequestMethod(body==null?"GET":"POST");
        if(body!=null){byte[] bytes=body.toString().getBytes(StandardCharsets.UTF_8);c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");c.setFixedLengthStreamingMode(bytes.length);try(java.io.OutputStream o=c.getOutputStream()){o.write(bytes);}}
        int status=c.getResponseCode();
        if(status!=200){
          String msg=status==401?"Invalid or expired payroll login.":status==403?"Payroll denied this operation.":status==429?"Too many requests. Try again later.":"Payroll service unavailable (HTTP "+status+").";
          if(path.startsWith("/api/attendance-pilot/")||path.startsWith("/api/attendance-payroll-v53/")){
            try(InputStream in=c.getErrorStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
              if(in!=null){byte[] buf=new byte[1024];for(int n;(n=in.read(buf))!=-1;){if(out.size()+n>4096)break;out.write(buf,0,n);}
                String m=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8)).optString("message");
                if(m.matches("[A-Za-z0-9 .;,:’–/()_-]{1,220}"))msg=m;
              }
            }catch(Exception ignored){}
          }
          throw new Failure(status,msg);
        }
        try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
          byte[] buf=new byte[4096];for(int n;(n=in.read(buf))!=-1;){if(out.size()+n>((path.equals("/api/attendance-pilot/device/punch")||path.equals("/api/attendance-pilot/device/punch-profile")||path.equals("/api/attendance-pilot/device/profile-preload")||path.equals("/api/attendance-payroll-v53/punch"))?800000:524288))throw new Failure(503,"Payroll response too large.");out.write(buf,0,n);}
          return new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
        }
      }finally{c.disconnect();}
    }
}
