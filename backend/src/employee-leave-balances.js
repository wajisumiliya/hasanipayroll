export function employeeLeaveView(employee, role) {
  if (!employee || String(role).toUpperCase() === 'ADMIN') return employee;
  const {medical_leave_balance, medical_leave_opening_month, ...visible} = employee;
  return visible;
}

export async function employeeAnnualLeaveView(pool, employee) {
  if (!employee || employee.annual_leave_balance == null) return employee;
  const result = await pool.query(
    "SELECT app_private.closed_month_leave_balances($1)->'annual_remaining' AS remaining",
    [employee.employee_id],
  );
  return {...employee, annual_leave_balance: result.rows[0]?.remaining ?? null};
}
