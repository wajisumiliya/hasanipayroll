package com.hasani.attendance.test;
final class CredentialTrialTest {
 private static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args)throws Exception{
  CredentialTrial t=new CredentialTrial();
  check(!CredentialTrial.validPin("123456".toCharArray()));
  check(!CredentialTrial.validPin("111111".toCharArray()));
  check(!t.verify("792461".toCharArray(),1));
  t.setup("792461".toCharArray());check(t.configured());check(t.verify("792461".toCharArray(),2));
  byte[] card={1,2,3,4};t.pair(card);check(t.cardMatches(card));check(!t.cardMatches(new byte[]{1,2,3,5}));
  for(int i=0;i<5;i++)check(!t.verify("792462".toCharArray(),100+i));
  check(t.locked(105));check(!t.verify("792461".toCharArray(),105));check(t.verify("792461".toCharArray(),300105));
  t.clear();check(!t.configured()&&!t.cardPaired());System.out.println("CredentialTrial: 16 checks passed");
 }
}
