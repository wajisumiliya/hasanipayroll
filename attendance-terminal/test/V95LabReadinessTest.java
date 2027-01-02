package com.hasani.attendance.test;
final class V95LabReadinessTest {
    static void check(boolean b){if(!b)throw new AssertionError("Readiness regression");}
    public static void main(String[] args){
        As608LabIdentity i=new As608LabIdentity();
        check(!V95LabReadiness.verifiedPair(i,100,0));
        i.verifiedEnrollment(100,0);
        check(!V95LabReadiness.verifiedPair(i,100,0));
        i.verifiedEnrollment(100,1);
        check(V95LabReadiness.verifiedPair(i,100,0));
        check(!V95LabReadiness.verifiedPair(i,100,1));
        i.verifiedEnrollment(100,2);i.verifiedEnrollment(100,3);
        check(V95LabReadiness.verifiedPair(i,100,1));
        check(!V95LabReadiness.verifiedPair(i,3,0));
        i.clear();check(!V95LabReadiness.verifiedPair(i,100,0));
        check(V95LabReadiness.blocker(true,true,1,1,2,1).isEmpty());
        check(!V95LabReadiness.blocker(true,true,0,0,0,1).isEmpty());
        check(!V95LabReadiness.blocker(true,true,13,0,0,1).isEmpty());
        check(!V95LabReadiness.blocker(false,true,1,0,0,1).isEmpty());
        check(!V95LabReadiness.blocker(true,false,1,0,0,1).isEmpty());
        check(!V95LabReadiness.blocker(true,true,2,1,1,1).isEmpty());
        check(!V95LabReadiness.blocker(true,true,1,1,128,1).isEmpty());
        check(!V95LabReadiness.blocker(true,true,1,1,1,0).isEmpty());
        check(V95LabReadiness.canAssign(true,0,12));
        check(V95LabReadiness.canAssign(true,12,12));
        check(!V95LabReadiness.canAssign(true,12,11));
        check(!V95LabReadiness.canAssign(false,0,1));
        check(!V95LabReadiness.canAssign(true,0,0));
        System.out.println("V9.5 lab readiness: 19 assertions passed");
    }
}
