package com.hasani.attendance.test;
import android.content.Context;
import android.content.SharedPreferences;
import java.util.UUID;

/** Local rehearsal metadata only. Not a trusted server credential or real branch assignment. */
final class V91DeviceProfile {
 private final SharedPreferences prefs;
 V91DeviceProfile(Context context){prefs=context.getSharedPreferences("v91_synthetic_device",Context.MODE_PRIVATE);}
 synchronized String id(){
  String id=prefs.getString("id",null);
  if(id==null){id=UUID.randomUUID().toString();if(!prefs.edit().putString("id",id).commit())throw new IllegalStateException("Device identity not saved");}
  return id;
 }
 int terminal(){return prefs.getInt("terminal",0);}
 void assign(int terminal){
  if(terminal<1||terminal>12)throw new IllegalArgumentException("Select synthetic terminal 1–12");
  if(!prefs.edit().putInt("terminal",terminal).commit())throw new IllegalStateException("Assignment not saved");
 }
 static String branch(int terminal){return terminal==0?"UNASSIGNED":String.format(java.util.Locale.US,"TEST-BRANCH-%02d",terminal);}
}
