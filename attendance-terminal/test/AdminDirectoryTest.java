package com.hasani.attendance.test;
import org.json.JSONObject;
import org.json.JSONArray;
public final class AdminDirectoryTest {
 static int checks=0;
 static void ok(boolean result){checks++;if(!result)throw new AssertionError("check "+checks);}
 static JSONObject admin()throws Exception{return new JSONObject().put("role","admin").put("isActive",true).put("displayName","Admin Test").put("adminScoped",false).put("staffScope",JSONObject.NULL);}
 static JSONObject login(JSONObject u)throws Exception{return new JSONObject().put("ok",true).put("accessToken","mock-token").put("user",u);}
 static JSONObject me(JSONObject u)throws Exception{return new JSONObject().put("ok",true).put("user",u);}
 static JSONObject branch(String i,String n,boolean active)throws Exception{return new JSONObject().put("id",i).put("name",n).put("is_active",active);}
 static JSONObject employee(String i,String n,String b,boolean active)throws Exception{return new JSONObject().put("employee_id",i).put("name",n).put("branch_id",b).put("is_active",active);}
 interface Job{void run()throws Exception;}
 static void denied(Job j)throws Exception{try{j.run();throw new AssertionError("Expected denial");}catch(PayrollApi.Failure e){ok(e.code==403);}}
 public static void main(String[] args)throws Exception{
  JSONObject u=admin();
  AdminDirectory a=new AdminDirectory((p,t,b)->{
    if(p.equals("/api/auth/login")){ok(t==null&&b.optString("username").equals("admin"));return login(u);}
    ok("mock-token".equals(t)&&b==null);
    if(p.equals("/api/auth/me"))return me(u);
    if(p.equals("/api/branches"))return new JSONObject().put("ok",true).put("branches",new JSONArray().put(branch("J","Jitra",true)).put(branch("A","Amanjaya",true)));
    ok(p.equals("/api/neon/preview/employees"));
    return new JSONObject().put("ok",true).put("employees",new JSONArray().put(employee("HED2073","Sample A","J",true)).put(employee("S2","Sample B","A",false)).put(employee("S3","Outside","OTHER",true)));
  });
  AdminDirectory.Session s=a.login("admin","mock");
  AdminDirectory.Roster r=a.roster(s);
  ok(r.branches.size()==2);ok(r.employees.size()==2);
  AdminDirectory.Branch j=r.branches.get(1);ok(j.id.equals("Jitra")||j.id.equals("J"));
  ok(r.filter(j,"").size()==1);ok(r.filter(j,"hed2073").get(0).id.equals("HED2073"));
  ok(r.filter(j,"S2").isEmpty());ok(r.filter(null,"").isEmpty());
  ok(r.filter(r.branches.get(0),"").get(0).active==false);
  denied(()->new AdminDirectory((p,t,b)->login(admin().put("role","employee"))).login("x","x"));
  denied(()->new AdminDirectory((p,t,b)->login(admin().put("adminScoped",true))).login("x","x"));
  denied(()->new AdminDirectory((p,t,b)->login(admin().put("staffScope","attendance"))).login("x","x"));
  denied(()->new AdminDirectory((p,t,b)->login(admin().put("isReviewer",true))).login("x","x"));
  denied(()->new AdminDirectory((p,t,b)->login(admin().put("isActive",false))).login("x","x"));
  denied(()->new AdminDirectory((p,t,b)->login(admin().put("mustChangePassword",true))).login("x","x"));
  // required step belongs to response, not only user object
  denied(()->new AdminDirectory((p,t,b)->login(admin()).put("requiresPasswordChange",true)).login("x","x"));
  System.out.println("PASS: "+checks+" administrator directory checks");
 }
}
