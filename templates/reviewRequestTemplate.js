const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const reviewRequestTemplate = (order, frontendBaseUrl) => {
  const firstName = escapeHtml(order?.shippingInfo?.firstName || "Customer");
  const baseUrl = String(frontendBaseUrl || "http://localhost:5173").replace(
    /\/+$/,
    "",
  );
  const storeReviewUrl = `${baseUrl}/reviews?type=store`;

  const productItemsHtml = (order.items || [])
    .map((item) => {
      const productUrl = `${baseUrl}/reviews?type=product&orderId=${encodeURIComponent(
        String(order._id),
      )}&productId=${encodeURIComponent(String(item.productId || ""))}`;

      return `
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #1e293b;">
            <div style="font-size: 16px; font-weight: 700; color: #ffffff; margin-bottom: 4px;">
              ${escapeHtml(item.name)}
            </div>
            <a href="${productUrl}" style="font-size: 14px; color: #93c5fd; text-decoration: none; font-weight: 500;">
              Share your experience &rarr;
            </a>
          </td>
        </tr>
      `;
    })
    .join("");

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>How are your new products?</title>
</head>
<body style="margin:0; padding:0; background-color:#050814; font-family: Arial, Helvetica, sans-serif; color:#e2e8f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050814; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px; background-color:#0b1224; border:1px solid #1e293b; border-radius:16px; overflow:hidden;">
          <tr>
            <td style="padding: 28px 28px 18px 28px;">
              <p style="margin:0 0 14px 0; font-size:16px; color:#ffffff;">
                Hi ${firstName},
              </p>
              <p style="margin:0 0 14px 0; font-size:15px; line-height:1.6; color:#e2e8f0;">
                We hope you're enjoying your recent purchases from <strong>TECH ZONE</strong>!
              </p>
              <p style="margin:0 0 18px 0; font-size:15px; line-height:1.6; color:#e2e8f0;">
                Please share your experience with these products.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${productItemsHtml}
              </table>

              <p style="margin:18px 0 0 0; font-size:13px; color:#94a3b8;">
                You can review each product individually.
              </p>

              <div style="margin-top:22px; padding-top:16px; border-top:1px solid #1e293b;">
                <p style="margin:0 0 8px 0; font-size:13px; color:#cbd5e1;">
                  Want to share feedback about our store &amp; service? (Optional)
                </p>
                <a href="${storeReviewUrl}" style="display:inline-block; padding:10px 18px; border-radius:8px; background-color:#5b47fb; color:#ffffff; font-size:13px; font-weight:600; text-decoration:none;">
                  Write a Store Review
                </a>
              </div>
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

export default reviewRequestTemplate;
