package com.hasani.attendance.test;

import java.util.Locale;

/** UI eligibility only. Server pilot authorization and signed proof remain mandatory. */
final class EnrollmentPolicy {
  private EnrollmentPolicy(){}
  private static String normalize(String value){
    return value==null?"":value.trim().toUpperCase(Locale.ROOT);
  }
  static boolean eligibleEmployee(boolean branchActive,String branchId,boolean employeeActive,String employeeId,String assignedBranch){
    String branch=normalize(branchId);
    return branchActive&&employeeActive&&!branch.isEmpty()&&!normalize(employeeId).isEmpty()&&branch.equals(normalize(assignedBranch));
  }
  static boolean mayRegisterLocal(boolean adminSignedIn,boolean externalSetup,boolean branchActive,String branchId,boolean employeeActive,String employeeId,String assignedBranch){
    return adminSignedIn&&!externalSetup&&"HED2073".equals(normalize(employeeId))
      &&eligibleEmployee(branchActive,branchId,employeeActive,employeeId,assignedBranch);
  }
}
