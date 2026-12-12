import nodemailer from 'nodemailer';

export function createMailTransporter(env = process.env) {
  const smtpHost = String(
    env.SMTP_HOST ||
      env.MAIL_HOST ||
      "",
  )
    .replace(/['"\r\n]/g, "")
    .trim();

  const smtpUser = String(
    env.SMTP_USER ||
      env.MAIL_USER ||
      env.EMAIL_USER ||
      env.GMAIL_USER ||
      "",
  )
    .replace(/['"\r\n]/g, "")
    .trim();

  const smtpPassword = String(
    env.SMTP_PASSWORD ||
      env.SMTP_PASS ||
      env.MAIL_PASSWORD ||
      env.EMAIL_PASSWORD ||
      env.GMAIL_APP_PASSWORD ||
      env.GMAIL_PASSWORD ||
      "",
  )
    .replace(/['"\s\r\n]/g, "")
    .trim();

  if (!smtpUser || !smtpPassword) {
    throw new Error(
      "Email is not configured. Set SMTP_USER and SMTP_PASSWORD " +
        "(or GMAIL_USER and GMAIL_APP_PASSWORD) in Render.",
    );
  }

  // If using Gmail or no custom host specified, use Nodemailer's built-in Gmail service
  if (!smtpHost || smtpHost.toLowerCase().includes("gmail")) {
    return nodemailer.createTransport({
      service: "gmail",
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 8000,
      auth: {
        user: smtpUser,
        pass: smtpPassword,
      },
    });
  }

  const smtpPort = Number(
    String(env.SMTP_PORT || 587).replace(/['"\r\n]/g, "").trim(),
  );

  const smtpSecure =
    String(env.SMTP_SECURE || "false").toLowerCase().includes("true") ||
    smtpPort === 465;

  return nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 8000,
    auth: {
      user: smtpUser,
      pass: smtpPassword,
    },
  });
}
