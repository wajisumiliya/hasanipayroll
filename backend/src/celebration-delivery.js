export async function recordCelebrationPush(pool, push, wish, type) {
  let result;
  try {
    result = await push(pool, {
      title: wish.title, body: wish.body, audience: 'employee', type,
      employeeIds: [wish.employee_id], branchId: null, taxYear: '',
      mobileOnly: true,
    });
  } catch {
    result = { pushStatus: 'unavailable' };
  }
  await pool.query(`
    UPDATE app_private.celebration_delivery
    SET status=$2, accepted_devices=$3, attempted_devices=$4, attempted_at=now()
    WHERE notification_id=$1
  `, [wish.notification_id, result.pushStatus || 'unconfirmed',
    result.sent ?? 0, result.attempted ?? 0]);
}
