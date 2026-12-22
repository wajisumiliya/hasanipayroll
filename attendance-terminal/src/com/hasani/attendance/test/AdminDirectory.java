package com.hasani.attendance.test;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

final class AdminDirectory {
  private final PayrollApi.Transport transport;
  AdminDirectory(){this(PayrollApi::https);}
  AdminDirectory(PayrollApi.Transport transport){this.transport=transport;}
  static final class Branch {
    final String id,name;final boolean active;
    Branch(String i,String n,boolean a){id=i;name=n;active=a;}
    @Override public String toString(){return name+(active?"":" (inactive / status unknown)")+" • "+id;}
  }
  static final class Employee {
    final String id,name,branch;final boolean active;final String employment;
    Employee(String i,String n,String b,boolean a,String e){id=i;name=n;branch=b;active=a;employment=e;}
  }
  static final class Roster {
    final List<Branch> branches;final List<Employee> employees;final boolean possiblyTruncated;
    Roster(List<Branch> b,List<Employee> e,boolean t){branches=Collections.unmodifiableList(b);employees=Collections.unmodifiableList(e);possiblyTruncated=t;}
    List<Employee> filter(Branch branch,String q){
      List<Employee> result=new ArrayList<>();if(branch==null)return result;
      String search=norm(q);
      for(Employee e:employees)if(norm(e.branch).equals(norm(branch.id))&&(search.isEmpty()||norm(e.id).contains(search)||norm(e.name).contains(search)))result.add(e);
      return result;
    }
  }
  static final class Session {
    final String token,name;
    Session(String t,String n){token=t;name=n;}
  }
  static String norm(String s){return s==null?"":s.trim().toUpperCase(Locale.ROOT);}
  static String value(JSONObject r,String k){return r.isNull(k)?"":r.optString(k,"").trim();}
  static void verifyAdmin(JSONObject u) throws PayrollApi.Failure{
    if(u==null||!"admin".equalsIgnoreCase(value(u,"role"))||!u.optBoolean("isActive",false)||u.optBoolean("isReviewer",false)||u.optBoolean("adminScoped",false)||u.optBoolean("mustChangePassword",false)||!u.isNull("staffScope"))
      throw new PayrollApi.Failure(403,"Use an active unrestricted payroll administrator account. Existing scoped permissions are preserved.");
  }
  Session login(String username,String password)throws Exception {
    JSONObject b=new JSONObject().put("username",username).put("password",password);
    JSONObject r=transport.request("/api/auth/login",null,b);
    if(r.optBoolean("requiresPasswordChange")||r.optBoolean("firstLogin")||r.optBoolean("requiresOtp"))throw new PayrollApi.Failure(403,"Complete required sign-in steps in the existing Payroll app.");
    if(!r.optBoolean("ok"))throw new PayrollApi.Failure(401,"Admin login was not accepted.");
    verifyAdmin(r.optJSONObject("user"));String token=r.optString("accessToken","");
    if(token.isEmpty()||token.length()>16000)throw new PayrollApi.Failure(401,"No valid payroll session returned.");
    JSONObject me=transport.request("/api/auth/me",token,null);
    if(!me.optBoolean("ok"))throw new PayrollApi.Failure(401,"Admin session could not be verified.");
    JSONObject u=me.optJSONObject("user");verifyAdmin(u);
    return new Session(token,value(u,"displayName"));
  }
  Roster roster(Session s)throws Exception {
    if(s==null||s.token.isEmpty())throw new PayrollApi.Failure(401,"Administrator sign-in required.");
    JSONObject me=transport.request("/api/auth/me",s.token,null);
    if(!me.optBoolean("ok"))throw new PayrollApi.Failure(401,"Admin session could not be verified.");
    verifyAdmin(me.optJSONObject("user"));
    JSONObject b=transport.request("/api/branches",s.token,null);
    JSONObject d=transport.request("/api/neon/preview/employees",s.token,null);
    JSONArray ba=b.optJSONArray("branches"),ea=d.optJSONArray("employees");
    if(!b.optBoolean("ok")||!d.optBoolean("ok")||ba==null||ea==null||ba.length()>2000||ea.length()>500)
      throw new PayrollApi.Failure(503,"Unexpected directory response.");
    List<Branch> branches=new ArrayList<>();Set<String> ids=new HashSet<>();
    for(int i=0;i<ba.length();i++){JSONObject row=ba.optJSONObject(i);if(row==null)continue;
      String id=value(row,"id"),name=value(row,"name");
      if(id.isEmpty()||!ids.add(norm(id)))continue;
      branches.add(new Branch(id,name.isEmpty()?id:name,row.optBoolean("is_active",false)));
    }
    List<Employee> employees=new ArrayList<>();Set<String> seen=new HashSet<>();
    for(int i=0;i<ea.length();i++){JSONObject row=ea.optJSONObject(i);if(row==null)continue;
      String id=value(row,"employee_id"),name=value(row,"name"),branch=value(row,"branch_id");
      if(id.isEmpty()||!ids.contains(norm(branch))||!seen.add(norm(id)))continue;
      employees.add(new Employee(id,name.isEmpty()?id:name,branch,row.optBoolean("is_active",false),value(row,"employment_status")));
    }
    branches.sort(Comparator.comparing(x->norm(x.name)));employees.sort(Comparator.comparing(x->norm(x.name)));
    return new Roster(branches,employees,ea.length()==500);
  }
}
