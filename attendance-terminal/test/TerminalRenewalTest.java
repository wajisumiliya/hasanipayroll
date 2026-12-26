package com.hasani.attendance.test;

public final class TerminalRenewalTest {
 static final String OLD="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",NEXT="BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
 static void eq(Object a,Object b){if(!a.equals(b))throw new AssertionError(a+" != "+b);}
 static final class Fixture implements TerminalRenewal.Store,TerminalRenewal.Server{
  TerminalRenewal.State stored=TerminalRenewal.State.current(OLD);String serverToken=OLD,identity="terminal-1";boolean due=true,enabled=true,failSave,failPromote,lost,denyRotation,network;int rotations,saves;boolean sawPersisted;
  public TerminalRenewal.State load(){return stored;}
  public void save(TerminalRenewal.State state)throws Exception{
   saves++;if(failSave||failPromote&&state.pending.isEmpty())throw new java.io.IOException("storage");
   stored=state;
  }
  public TerminalRenewal.Status status(String token)throws Exception{
   if(network)throw new java.io.IOException("network");
   if(!serverToken.equals(token))throw new TerminalRenewal.Unauthorized();
   return new TerminalRenewal.Status(identity,"branch","label","expiry",enabled,due,new String[]{"PIN"});
  }
  public void rotate(String current,String next,String expected)throws Exception{
   rotations++;sawPersisted=stored.current.equals(current)&&stored.pending.equals(next)&&stored.device.equals(expected);
   if(!sawPersisted)throw new AssertionError("rotated without stored candidate");
   if(denyRotation)throw new java.io.IOException("disabled");
   if(!serverToken.equals(current))throw new TerminalRenewal.Unauthorized();
   serverToken=next;due=false;if(lost)throw new java.io.IOException("lost response");
  }
  TerminalRenewal service(){return new TerminalRenewal(this,this,()->NEXT);}
 }
 public static void main(String[] args)throws Exception{
  Fixture f=new Fixture();f.enabled=false;eq(f.service().refresh().token,OLD);eq(f.rotations,0);
  f=new Fixture();f.due=false;eq(f.service().refresh().token,OLD);eq(f.rotations,0);
  f=new Fixture();eq(f.service().refresh().token,NEXT);eq(f.stored.pending,"");eq(f.stored.current,NEXT);eq(f.rotations,1);eq(f.sawPersisted,true);
  f=new Fixture();f.lost=true;eq(f.service().refresh().token,NEXT);eq(f.stored.current,NEXT);
  f=new Fixture();f.failPromote=true;try{f.service().refresh();throw new AssertionError();}catch(java.io.IOException expected){}
  eq(f.stored.pending,NEXT);eq(f.serverToken,NEXT);f.failPromote=false;eq(f.service().refresh().token,NEXT);eq(f.rotations,1);
  f=new Fixture();f.denyRotation=true;TerminalRenewal.Result retry=f.service().refresh();eq(retry.retry,true);eq(retry.token,OLD);eq(f.stored.pending,NEXT);
  f.denyRotation=false;eq(f.service().refresh().token,NEXT);
  f=new Fixture();f.failSave=true;try{f.service().refresh();throw new AssertionError();}catch(java.io.IOException expected){}eq(f.rotations,0);eq(f.serverToken,OLD);
  f=new Fixture();f.network=true;try{f.service().refresh();throw new AssertionError();}catch(java.io.IOException expected){}eq(f.stored.current,OLD);eq(f.rotations,0);
  f=new Fixture();f.stored=new TerminalRenewal.State(OLD,NEXT,"terminal-1");f.serverToken=NEXT;f.identity="other";try{f.service().refresh();throw new AssertionError();}catch(SecurityException expected){}eq(f.stored.pending,NEXT);eq(f.rotations,0);
  f=new Fixture();f.stored=new TerminalRenewal.State(OLD,NEXT,"terminal-1");f.serverToken="revoked";try{f.service().refresh();throw new AssertionError();}catch(TerminalRenewal.Unauthorized expected){}eq(f.stored.pending,NEXT);eq(f.rotations,0);
  f=new Fixture();try{f.service().authorize(NEXT);throw new AssertionError();}catch(TerminalRenewal.Unauthorized expected){}eq(f.stored.current,OLD);
  f=new Fixture();f.stored=TerminalRenewal.State.empty();eq(f.service().refresh()==null,true);
  eq(TerminalRenewal.valid(TerminalRenewal.newToken()),true);
  System.out.println("Terminal renewal: 14 recovery, gate, identity and storage assertions passed.");
 }
}
