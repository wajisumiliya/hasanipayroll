package com.hasani.attendance.test;

public final class EnrollmentPolicyTest {
  static int checks;
  static void check(boolean result){checks++;if(!result)throw new AssertionError("check "+checks);}
  public static void main(String[] args){
    check(EnrollmentPolicy.mayRegisterLocal(true,false,true,"JITRA",true,"HED2073","JITRA"));
    check(!EnrollmentPolicy.mayRegisterLocal(true,false,true,"JITRA",true,"HED2074","JITRA"));
    check(!EnrollmentPolicy.mayRegisterLocal(true,true,true,"JITRA",true,"HED2073","JITRA"));
    check(!EnrollmentPolicy.mayRegisterLocal(true,true,true,"JITRA",true,"HED2074","JITRA"));
    check(!EnrollmentPolicy.mayRegisterLocal(false,false,true,"JITRA",true,"HED2073","JITRA"));
    check(!EnrollmentPolicy.mayRegisterLocal(true,false,false,"JITRA",true,"HED2073","JITRA"));
    check(!EnrollmentPolicy.mayRegisterLocal(true,false,true,"JITRA",false,"HED2073","JITRA"));
    check(!EnrollmentPolicy.mayRegisterLocal(true,false,true,"JITRA",true,"HED2073","GURUN"));
    check(EnrollmentPolicy.eligibleEmployee(true,"JITRA",true,"HED2074","jitra"));
    check(!EnrollmentPolicy.eligibleEmployee(true,"JITRA",false,"HED2074","JITRA"));
    check(!EnrollmentPolicy.eligibleEmployee(false,"JITRA",true,"HED2074","JITRA"));
    check(!EnrollmentPolicy.eligibleEmployee(true,"JITRA",true,"HED2074","GURUN"));
    check(!EnrollmentPolicy.eligibleEmployee(true,"",true,"HED2074",""));
    check(!EnrollmentPolicy.eligibleEmployee(true,"JITRA",true,null,"JITRA"));
    System.out.println("Enrollment policy checks passed: "+checks);
  }
}
