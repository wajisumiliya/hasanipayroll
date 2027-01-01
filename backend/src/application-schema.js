import { readFile } from 'node:fs/promises';
import { drainPayslipNotifications } from './payslip-notifications.js';
const VERSION = '20261020_neon_application_api_v1';
export async function ensureApplicationSchema(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('hasani-application-schema'))");
    await client.query('CREATE SCHEMA IF NOT EXISTS app_private');
    await client.query('REVOKE ALL ON SCHEMA app_private FROM PUBLIC');
    await client.query(`CREATE TABLE IF NOT EXISTS app_private.schema_migrations (
      version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const existing = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [VERSION]);
    if (!existing.rowCount) {
      let sql = await readFile(new URL('../migrations/20261020_neon_application_api.sql', import.meta.url), 'utf8');
      sql = sql.replace('\nBEGIN;\n', '\n').replace(/\nCOMMIT;\s*$/, '\n');
      await client.query(sql);
      await client.query('REVOKE ALL ON SCHEMA app_private FROM anon,authenticated');
      await client.query('REVOKE ALL ON ALL TABLES IN SCHEMA app_private FROM PUBLIC,anon,authenticated');
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [VERSION]);
    }
    const photoVersion = '20261020_neon_employee_photos_v1';
    const photoMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [photoVersion]);
    if (!photoMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261020_neon_employee_photos.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [photoVersion]);
    }
    const birthdayVersion = '20261023_birthday_wishes_v1';
    const birthdayMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [birthdayVersion]);
    if (!birthdayMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261023_birthday_wishes.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [birthdayVersion]);
    }
    const anniversaryVersion = '20261023_anniversary_wishes_v1';
    const anniversaryMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [anniversaryVersion]);
    if (!anniversaryMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261023_anniversary_wishes.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [anniversaryVersion]);
    }
    const celebrationVersion = '20261208_celebration_delivery';
    const celebrationMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [celebrationVersion]);
    if (!celebrationMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261208_celebration_delivery.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [celebrationVersion]);
    }
    const lateReviewVersion = '20261026_late_report_reviews_v1';
    const lateReviewMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [lateReviewVersion]);
    if (!lateReviewMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261026_late_report_reviews.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [lateReviewVersion]);
    }
    const leaveBalanceVersion = '20261031_employee_leave_balances_v1';
    const leaveBalanceMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [leaveBalanceVersion]);
    if (!leaveBalanceMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261031_employee_leave_balances.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [leaveBalanceVersion]);
    }
    const mcOpeningVersion = '20261031_mc_opening_balances_v1';
    const mcOpeningMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [mcOpeningVersion]);
    if (!mcOpeningMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261031_mc_opening_balances.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [mcOpeningVersion]);
    }
    const attendanceStatusVersion = '20261031_attendance_ul_ph_ganti_v1';
    const attendanceStatusMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [attendanceStatusVersion]);
    if (!attendanceStatusMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261031_attendance_ul_ph_ganti.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [attendanceStatusVersion]);
    }
    const shiftSnapshotVersion = '20261031_attendance_shift_snapshots_v1';
    const shiftSnapshotMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [shiftSnapshotVersion]);
    if (!shiftSnapshotMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261031_attendance_shift_snapshots.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [shiftSnapshotVersion]);
    }
    const ulUnpaidVersion = '20261031_attendance_ul_unpaid_v1';
    const ulUnpaidMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [ulUnpaidVersion]);
    if (!ulUnpaidMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261031_attendance_ul_unpaid.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [ulUnpaidVersion]);
    }
    const incrementSyncVersion = '20261101_payroll_increment_sync_v1';
    const incrementSyncMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [incrementSyncVersion]);
    if (!incrementSyncMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261101_payroll_increment_sync.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [incrementSyncVersion]);
    }
    const incrementBaselineVersion = '20261203_increment_attendance_baseline_v1';
    if (!(await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [incrementBaselineVersion])).rowCount) {
      await client.query(await readFile(new URL('../migrations/20261203_increment_attendance_baseline.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [incrementBaselineVersion]);
    }
    const adjustmentVersion = '20261114_payroll_employer_epf_adjustments_v1';
    if (!(await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [adjustmentVersion])).rowCount) {
      await client.query(await readFile(new URL('../migrations/20261114_payroll_employer_epf_adjustments.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [adjustmentVersion]);
    }
    const componentAdjustmentVersion = '20261114_payroll_component_adjustments_v1';
    if (!(await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [componentAdjustmentVersion])).rowCount) {
      await client.query(await readFile(new URL('../migrations/20261114_payroll_component_adjustments.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [componentAdjustmentVersion]);
    }
    const transferVersion = '20261103_employee_salary_transfer_v1';
    const transferMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [transferVersion]);
    if (!transferMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261103_employee_salary_transfer.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [transferVersion]);
    }
    const allowanceVersion = '20261104_attendance_allowance_baseline_v1';
    const allowanceMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [allowanceVersion]);
    if (!allowanceMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261104_attendance_allowance_baseline.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [allowanceVersion]);
    }
    const noticeVersion = '20261104_payslip_publication_notifications_v1';
    const noticeMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [noticeVersion]);
    if (!noticeMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261104_payslip_publication_notifications.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [noticeVersion]);
    }
    const welfareVersion = '20261126_employee_welfare_v1';
    const welfareMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [welfareVersion]);
    if (!welfareMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261126_employee_welfare.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [welfareVersion]);
    }
    const temporarySalaryVersion = '20261108_salary_report_temporary_payroll_v1';
    const temporarySalaryMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [temporarySalaryVersion]);
    if (!temporarySalaryMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261108_salary_report_temporary_payroll.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [temporarySalaryVersion]);
    }
    const assignmentVersion = '20261107_salary_report_branch_assignments_v1';
    const assignmentMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [assignmentVersion]);
    if (!assignmentMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261107_salary_report_branch_assignments.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [assignmentVersion]);
    }
    const recoveryVersion = '20261104_payslip_push_registration_recovery_v1';
    const recoveryMigration = await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [recoveryVersion]);
    if (!recoveryMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261104_payslip_push_registration_recovery.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [recoveryVersion]);
    }
    const branchReleaseVersion = '20261205_branch_payslip_release_v1';
    const branchReleaseMigration = await client.query(
      'SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [branchReleaseVersion],
    );
    if (!branchReleaseMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261205_branch_payslip_release.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [branchReleaseVersion]);
    }
    const customNoticeVersion = '20261205_custom_payslip_notifications_v1';
    const customNoticeMigration = await client.query(
      'SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [customNoticeVersion],
    );
    if (!customNoticeMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261205_custom_payslip_notifications.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [customNoticeVersion]);
    }
    const incrementNoticeVersion = '20261205_custom_increment_notifications_v1';
    const incrementNoticeMigration = await client.query(
      'SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [incrementNoticeVersion],
    );
    if (!incrementNoticeMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261205_custom_increment_notifications.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [incrementNoticeVersion]);
    }
    const multiBranchReleaseVersion = '20261205_multi_branch_payslip_release_v1';
    const multiBranchReleaseMigration = await client.query(
      'SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [multiBranchReleaseVersion],
    );
    if (!multiBranchReleaseMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261205_multi_branch_payslip_release.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [multiBranchReleaseVersion]);
    }
    const incrementPushVersion = '20261205_increment_push_delivery_v1';
    const incrementPushMigration = await client.query(
      'SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [incrementPushVersion],
    );
    if (!incrementPushMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261205_increment_push_delivery.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [incrementPushVersion]);
    }
    const employeeDatesVersion = '20261206_employee_status_dates_v1';
    const employeeDatesMigration = await client.query(
      'SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [employeeDatesVersion],
    );
    if (!employeeDatesMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261206_employee_status_dates.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [employeeDatesVersion]);
    }
    const closedLeaveVersion = '20261206_closed_month_leave_balances_v1';
    const closedLeaveMigration = await client.query(
      'SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [closedLeaveVersion],
    );
    if (!closedLeaveMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261206_closed_month_leave_balances.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [closedLeaveVersion]);
    }
    const localLeaveVersion = '20261206_local_leave_entitlement_2027_v1';
    const localLeaveMigration = await client.query(
      'SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [localLeaveVersion],
    );
    if (!localLeaveMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261206_local_leave_entitlement_2027.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [localLeaveVersion]);
    }
    const notificationEmailVersion = '20261212_notification_email';
    const notificationEmailMigration = await client.query(
      'SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [notificationEmailVersion],
    );
    if (!notificationEmailMigration.rowCount) {
      await client.query(await readFile(new URL('../migrations/20261212_notification_email.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [notificationEmailVersion]);
    }
    const eaDraftVersion = '20270101_ea_form_drafts';
    if (!(await client.query('SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [eaDraftVersion])).rowCount) {
      await client.query(await readFile(new URL('../migrations/20270101_ea_form_drafts.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO app_private.schema_migrations(version) VALUES ($1)', [eaDraftVersion]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK'); throw error;
  } finally { client.release(); }
}

// Replaces the former provider's pg_cron job. The SQL function locks pending
// schedules with SKIP LOCKED, so overlapping Render instances are safe.
export function startPayslipReleaseWorker(pool) {
  let running = false;
  let pending = false;
  let stopped = false;
  const wake = async () => {
    if (stopped) return;
    pending = true;
    if (running) return;
    running = true;
    try {
      while (pending && !stopped) {
        pending = false;
        try {
          await pool.query('SELECT public.release_due_payslips()');
          await drainPayslipNotifications(pool);
        } catch (error) {
          console.error('PAYSLIP RELEASE ERROR:', error.code || 'release_error');
        }
      }
    } finally {
      running = false;
    }
  };
  void wake();
  const timer = setInterval(wake, 60000);
  timer.unref();
  return {
    wake,
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}
