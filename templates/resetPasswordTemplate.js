const resetPasswordTemplate = (resetUrl) => {
  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="margin: 0; padding: 0; background-color: #f4f4f4; font-family: Arial, sans-serif;">
      <table role="presentation" style="width: 100%; border-collapse: collapse;">
        <tr>
          <td align="center" style="padding: 40px 0;">
            <table role="presentation" style="width: 600px; max-width: 100%; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
              <tr>
                <td style="padding: 40px 30px; text-align: center;">
                  <h1 style="margin: 0 0 20px; color: #333333; font-size: 24px; font-weight: 600;">Password Reset Request</h1>
                  <p style="margin: 0 0 30px; color: #666666; font-size: 16px; line-height: 1.5;">We received a request to reset your password. Click the button below to create a new password.</p>
                  <table role="presentation" style="margin: 0 auto;">
                    <tr>
                      <td style="border-radius: 4px; background-color: #000000;">
                        <a href="${resetUrl}" style="display: inline-block; padding: 14px 40px; color: #ffffff; text-decoration: none; font-size: 16px; font-weight: 500;">Reset Password</a>
                      </td>
                    </tr>
                  </table>
                  <p style="margin: 30px 0 0; color: #999999; font-size: 14px; line-height: 1.5;">This link will expire in 10 minutes for security reasons.</p>
                  <p style="margin: 20px 0 0; color: #999999; font-size: 14px; line-height: 1.5;">If you didn't request a password reset, please ignore this email or contact support if you have concerns.</p>
                </td>
              </tr>
              <tr>
                <td style="padding: 20px 30px; background-color: #f9f9f9; border-top: 1px solid #eeeeee; text-align: center; border-radius: 0 0 8px 8px;">
                  <p style="margin: 0; color: #999999; font-size: 12px;">This is an automated message, please do not reply to this email.</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
};

export default resetPasswordTemplate;