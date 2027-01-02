package com.hasani.attendance.test;
import java.io.IOException;
import java.util.Arrays;

/** Synthetic volunteers only. No real employee binding or production activation. */
final class V90As608Enrollment {
 static final class Result {
  final int rightSlot,leftSlot;
  final boolean productionActivated=false;
  Result(int r,int l){rightSlot=r;leftSlot=l;}
 }
 private boolean attempted;
 synchronized Result run(As608Protocol reader,As608Protocol.Progress progress,int employee)throws IOException{
  if(attempted)throw new IOException("Session already attempted. Inspect inventory before a new session.");
  attempted=true;
  As608Protocol.Parameters p=reader.probe();
  if(p.capacity<4)throw new IOException("Four reserved test slots required.");
  boolean[] initial=reader.occupied(p);
  if(employee<0||employee>1)throw new IOException("Select a synthetic employee.");
  int right=As608LabIdentity.slotFor(p.capacity,employee*2),left=right+1;
  if(initial[right]||initial[left])throw new IOException("Selected employee slots occupied. No overwrite or duplicate enrollment.");
  try{
   progress.update("Synthetic volunteer: RIGHT thumb");
   reader.enrollEmptyTestSlot(p,right,progress);
   verify(reader,p,right,progress);
   boolean[] expected=initial.clone();expected[right]=true;
   if(!Arrays.equals(expected,reader.occupied(p)))throw new IOException("Inventory changed after right thumb.");
   progress.update("Synthetic volunteer: LEFT thumb");
   reader.enrollEmptyTestSlot(p,left,progress);
   verify(reader,p,left,progress);
   expected[left]=true;
   if(!Arrays.equals(expected,reader.occupied(p)))throw new IOException("Inventory changed after left thumb.");
   progress.update("Recheck RIGHT thumb");
   verify(reader,p,right,progress);
   progress.update("Recheck LEFT thumb");
   verify(reader,p,left,progress);
   if(!Arrays.equals(expected,reader.occupied(p)))throw new IOException("Final inventory changed.");
   return new Result(right,left);
  }catch(IOException|RuntimeException e){
   throw new IOException("Enrollment incomplete or uncertain. Templates may remain on sensor. Inspect inventory; do not automatically retry or erase.",e);
  }
 }
 private static void verify(As608Protocol reader,As608Protocol.Parameters p,int slot,As608Protocol.Progress progress)throws IOException{
  As608Protocol.Match match=reader.identify(p,progress);
  if(match==null||match.slot!=slot)throw new IOException("Expected test slot did not match.");
 }
}
