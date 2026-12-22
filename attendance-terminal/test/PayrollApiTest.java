package com.hasani.attendance.test;
import java.time.YearMonth;
import org.json.JSONObject;
import org.json.JSONArray;
public final class PayrollApiTest {
 static int checks=0;
 static void ok(boolean result){checks++;if(!result)throw new AssertionError("check "+checks);}
 static JSONObject user(String role,String id) throws Exception {return new JSONObject().put("role",role).put("employeeId",id).put("isActive",true).put("displayName","Test User");}
 static JSONObject login(JSONObject u) throws Exception {return new JSONObject().put("ok",true).put("accessToken","test-token").put("user",u);}
 static JSONObject response(JSONObject u) throws Exception {return new JSONObject().put("ok",true).put("user",u);}
 static JSONObject data(String id,String date) throws Exception {return new JSONObject().put("ok",true).put("attendance",new JSONArray().put(new JSONObject().put("employee_id",id).put("attendance_date",date)));}
 interface Step{void run() throws Exception;}
 static void denied(Step s,int code) throws Exception {try{s.run();throw new AssertionError("expected failure");}catch(PayrollApi.Failure e){ok(e.code==code);}}
 public static void main(String[] args) throws Exception {
  JSONObject own=user("employee","HED2073");
  PayrollApi api=new PayrollApi((p,t,b)->{
    if(p.equals("/api/auth/login")){ok(t==null&&b.optString("username").equals("HED2073"));return login(own);}
    ok("test-token".equals(t)&&b==null);
    if(p.equals("/api/auth/me"))return response(own);
    ok(p.equals("/api/attendance/employee-month?employee_id=HED2073&year=2026&month=12"));
    return data("HED2073","2026-12-20");
  });
  PayrollApi.Session s=api.login("HED2073","sample-only");
  ok(s.name.equals("Test User"));ok(api.attendance(s,YearMonth.of(2026,12)).length()==1);
  denied(()->new PayrollApi((p,t,b)->login(user("admin","HED2073"))).login("x","x"),403);
  denied(()->new PayrollApi((p,t,b)->login(user("employee","OTHER"))).login("x","x"),403);
  denied(()->new PayrollApi((p,t,b)->login(user("employee","HED2073").put("isActive",false))).login("x","x"),403);
  denied(()->new PayrollApi((p,t,b)->login(own).put("requiresPasswordChange",true)).login("x","x"),403);
  denied(()->new PayrollApi((p,t,b)->p.endsWith("login")?login(own):response(user("employee","OTHER"))).login("x","x"),403);
  denied(()->new PayrollApi((p,t,b)->data("OTHER","2026-12-20")).attendance(s,YearMonth.of(2026,12)),403);
  denied(()->new PayrollApi((p,t,b)->data("HED2073","2026-11-20")).attendance(s,YearMonth.of(2026,12)),403);
  System.out.println("PASS: "+checks+" payroll connector checks");
 }
}
