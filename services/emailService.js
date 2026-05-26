import getTransporter from "../config/mail.js";

const sendEmail = async ({ to, subject, html }) => {
  const transporter = getTransporter();

  const info = await transporter.sendMail({
    from: `"Tech Zone" <${process.env.MAIL_FROM}>`,
    to,
    subject,
    html,
  });

  return info;
};

export default sendEmail;
