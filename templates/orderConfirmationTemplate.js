const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const formatPrice = (amount) => `Rs. ${Number(amount || 0).toLocaleString()}`;

const formatDate = (dateValue) =>
  new Date(dateValue).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

const formatEstimatedRange = (start, end) => {
  const startStr = formatDate(start);
  const endStr = formatDate(end);
  return startStr === endStr ? startStr : `${startStr} - ${endStr}`;
};

const resolveImageUrl = (imageUrl = "") => {
  const raw = String(imageUrl || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  const baseUrl = String(process.env.FRONTEND_URL || "").replace(/\/+$/, "");
  if (baseUrl && raw.startsWith("/")) {
    return `${baseUrl}${raw}`;
  }
  return "";
};

const orderConfirmationTemplate = (order, options = {}) => {
  const isSystemCopy = options.isSystemCopy === true;
  const fullName = escapeHtml(
    `${order.shippingInfo.firstName} ${order.shippingInfo.lastName}`.trim(),
  );
  const customerEmail = escapeHtml(order.shippingInfo.email);
  const addressParts = [
    order.shippingInfo.streetAddress,
    order.shippingInfo.apartment,
    order.shippingInfo.city,
    order.shippingInfo.district,
    order.shippingInfo.postalCode,
  ]
    .filter(Boolean)
    .map(escapeHtml)
    .join(", ");

  const headerTitle = isSystemCopy
    ? "New Order Received!"
    : "Thank You for Your Order!";
  const headerSubtitle = isSystemCopy
    ? `New order #${escapeHtml(order.orderNumber)} placed by ${fullName}.`
    : `Order #${escapeHtml(order.orderNumber)} has been confirmed.`;
  const introText = isSystemCopy
    ? `A new order has been placed by <strong>${fullName}</strong> (${customerEmail}). Below are the full order details:`
    : `Hi ${fullName}, we've received your order and our team is preparing it for dispatch.`;

  const itemsHtml = order.items
    .map((item) => {
      const imgUrl = resolveImageUrl(item.image);
      const imageCell = imgUrl
        ? `
          <td width="52" valign="middle" style="padding: 12px 10px 12px 0; border-bottom: 1px solid #1f2937; width: 52px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
              <tr>
                <td width="44" height="44" align="center" valign="middle" bgcolor="#131a33" style="width: 44px; height: 44px; background-color: #131a33; background-image: linear-gradient(#131a33, #131a33); border: 1px solid #26314d; border-radius: 8px; padding: 2px;">
                  <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.name)}" width="40" height="40" style="display: block; width: 40px; height: 40px; object-fit: contain; border-radius: 6px; border: 0;" />
                </td>
              </tr>
            </table>
          </td>
        `
        : "";

      return `
        <tr>
          <td valign="middle" style="padding: 0; border-bottom: 1px solid #1f2937;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
              <tr>
                ${imageCell}
                <td valign="middle" style="padding: 12px 8px 12px 0; color: #f3f4f6; font-size: 14px; line-height: 1.4; word-break: break-word;">
                  ${escapeHtml(item.name)}
                </td>
              </tr>
            </table>
          </td>
          <td align="center" valign="middle" style="padding: 12px 6px; border-bottom: 1px solid #1f2937; color: #9ca3af; font-size: 14px; white-space: nowrap;">
            ${Number(item.qty)}
          </td>
          <td align="right" valign="middle" style="padding: 12px 0; border-bottom: 1px solid #1f2937; color: #f3f4f6; font-size: 14px; font-weight: 600; white-space: nowrap;">
            ${formatPrice(item.price * item.qty)}
          </td>
        </tr>
      `;
    })
    .join("");

  return `
    <!DOCTYPE html>
    <html lang="en" xmlns="http://www.w3.org/1999/xhtml">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <meta name="color-scheme" content="dark">
      <meta name="supported-color-schemes" content="dark">
      <title>${headerTitle}</title>
      <style>
        :root {
          color-scheme: dark;
          supported-color-schemes: dark;
        }
        body, table, td, p, a, div, span {
          -webkit-text-size-adjust: 100%;
          -ms-text-size-adjust: 100%;
        }
        @media only screen and (max-width: 600px) {
          .email-outer-pad {
            padding: 12px 8px !important;
          }
          .email-card {
            width: 100% !important;
            border-radius: 12px !important;
          }
          .email-header-pad {
            padding: 22px 16px !important;
          }
          .email-body-pad {
            padding: 20px 16px !important;
          }
          .email-footer-pad {
            padding: 16px !important;
          }
          .email-title {
            font-size: 20px !important;
          }
          .meta-stack {
            display: block !important;
            width: 100% !important;
            box-sizing: border-box !important;
            padding: 10px 14px !important;
            border-bottom: 1px solid #26314d !important;
          }
          .meta-stack-last {
            display: block !important;
            width: 100% !important;
            box-sizing: border-box !important;
            padding: 10px 14px !important;
            border-bottom: 0 !important;
          }
        }
      </style>
    </head>
    <body class="body" bgcolor="#050b18" style="margin: 0; padding: 0; width: 100% !important; background-color: #050b18; background-image: linear-gradient(#050b18, #050b18); font-family: Arial, Helvetica, sans-serif; color: #e5e7eb;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#050b18" style="width: 100%; border-collapse: collapse; background-color: #050b18; background-image: linear-gradient(#050b18, #050b18);">
        <tr>
          <td align="center" bgcolor="#050b18" class="email-outer-pad" style="padding: 32px 16px; background-color: #050b18; background-image: linear-gradient(#050b18, #050b18);">
            <table role="presentation" width="620" cellpadding="0" cellspacing="0" border="0" bgcolor="#0d1226" class="email-card" style="width: 100%; max-width: 620px; background-color: #0d1226; background-image: linear-gradient(#0d1226, #0d1226); border: 1px solid #1f2937; border-radius: 14px; overflow: hidden; border-collapse: separate;">
              <tr>
                <td class="email-header-pad" bgcolor="#5b3fe6" style="padding: 28px 30px; background-color: #5b3fe6; background-image: linear-gradient(90deg, #4f46e5, #7c3aed); text-align: center; border-radius: 14px 14px 0 0;">
                  <h1 class="email-title" style="margin: 0; color: #ffffff; font-size: 24px; line-height: 1.3; font-weight: 700;">${headerTitle}</h1>
                  <p style="margin: 8px 0 0; color: #e0e7ff; font-size: 14px; line-height: 1.4;">${headerSubtitle}</p>
                </td>
              </tr>

              <tr>
                <td class="email-body-pad" bgcolor="#0d1226" style="padding: 28px 30px; background-color: #0d1226; background-image: linear-gradient(#0d1226, #0d1226); color: #e5e7eb;">
                  <p style="margin: 0 0 18px; color: #d1d5db; font-size: 15px; line-height: 1.6;">
                    ${introText}
                  </p>

                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#131a33" style="width: 100%; border-collapse: separate; background-color: #131a33; background-image: linear-gradient(#131a33, #131a33); border: 1px solid #26314d; border-radius: 10px; margin-bottom: 24px;">
                    <tr>
                      <td class="meta-stack" bgcolor="#131a33" valign="top" style="padding: 14px 16px; width: 33%; background-color: #131a33; background-image: linear-gradient(#131a33, #131a33); border-radius: 10px 0 0 10px;">
                        <div style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">Order Number</div>
                        <div style="color: #ffffff; font-size: 14px; font-weight: 700; margin-top: 4px;">${escapeHtml(order.orderNumber)}</div>
                      </td>
                      <td class="meta-stack" bgcolor="#131a33" valign="top" style="padding: 14px 16px; width: 33%; background-color: #131a33; background-image: linear-gradient(#131a33, #131a33);">
                        <div style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">Order Date</div>
                        <div style="color: #ffffff; font-size: 14px; font-weight: 700; margin-top: 4px;">${formatDate(order.orderDate)}</div>
                      </td>
                      <td class="meta-stack-last" bgcolor="#131a33" valign="top" style="padding: 14px 16px; width: 34%; background-color: #131a33; background-image: linear-gradient(#131a33, #131a33); border-radius: 0 10px 10px 0;">
                        <div style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">Est. Delivery</div>
                        <div style="color: #c4b5fd; font-size: 14px; font-weight: 700; margin-top: 4px;">${formatEstimatedRange(order.estimatedDeliveryStart, order.estimatedDeliveryEnd)}</div>
                      </td>
                    </tr>
                  </table>

                  <h2 style="margin: 0 0 10px; color: #ffffff; font-size: 16px;">Order Summary</h2>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; margin-bottom: 18px;">
                    <thead>
                      <tr>
                        <th align="left" style="padding-bottom: 8px; border-bottom: 1px solid #374151; color: #9ca3af; font-size: 12px;">Product</th>
                        <th align="center" style="padding-bottom: 8px; border-bottom: 1px solid #374151; color: #9ca3af; font-size: 12px; white-space: nowrap;">Qty</th>
                        <th align="right" style="padding-bottom: 8px; border-bottom: 1px solid #374151; color: #9ca3af; font-size: 12px; white-space: nowrap;">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${itemsHtml}
                    </tbody>
                  </table>

                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
                    <tr>
                      <td style="padding: 4px 0; color: #9ca3af; font-size: 14px;">Subtotal</td>
                      <td align="right" style="padding: 4px 0; color: #f3f4f6; font-size: 14px; white-space: nowrap;">${formatPrice(order.subtotal)}</td>
                    </tr>
                    ${
                      Number(order.discount || 0) > 0
                        ? `<tr>
                            <td style="padding: 4px 0; color: #34d399; font-size: 14px;">Discount${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ""}</td>
                            <td align="right" style="padding: 4px 0; color: #34d399; font-size: 14px; white-space: nowrap;">- ${formatPrice(order.discount)}</td>
                          </tr>`
                        : ""
                    }
                    <tr>
                      <td style="padding: 4px 0; color: #9ca3af; font-size: 14px;">Delivery (${escapeHtml(order.deliveryMethod.label)})</td>
                      <td align="right" style="padding: 4px 0; color: #f3f4f6; font-size: 14px; white-space: nowrap;">${formatPrice(order.deliveryFee)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px 0 0; border-top: 1px solid #374151; color: #ffffff; font-size: 16px; font-weight: 700;">Total Amount</td>
                      <td align="right" style="padding: 10px 0 0; border-top: 1px solid #374151; color: #a78bfa; font-size: 18px; font-weight: 700; white-space: nowrap;">${formatPrice(order.total)}</td>
                    </tr>
                  </table>

                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#131a33" style="width: 100%; border-collapse: separate; background-color: #131a33; background-image: linear-gradient(#131a33, #131a33); border: 1px solid #26314d; border-radius: 10px;">
                    <tr>
                      <td bgcolor="#131a33" style="padding: 16px; background-color: #131a33; background-image: linear-gradient(#131a33, #131a33); border-radius: 10px;">
                        <div style="color: #ffffff; font-size: 14px; font-weight: 700; margin-bottom: 6px;">Delivery &amp; Payment Details</div>
                        <div style="color: #d1d5db; font-size: 13px; line-height: 1.6; word-break: break-word;">
                          <div><strong>Customer:</strong> ${fullName} (${customerEmail})</div>
                          <div><strong>Shipping Address:</strong> ${addressParts}</div>
                          <div><strong>Phone:</strong> ${escapeHtml(order.shippingInfo.phone)}</div>
                          <div><strong>Payment Method:</strong> ${escapeHtml(order.paymentSummary.label)}${order.paymentSummary.maskedCard ? ` (${escapeHtml(order.paymentSummary.maskedCard)})` : ""}</div>
                          ${order.shippingInfo.notes ? `<div><strong>Notes:</strong> ${escapeHtml(order.shippingInfo.notes)}</div>` : ""}
                        </div>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <tr>
                <td class="email-footer-pad" bgcolor="#090d1c" style="padding: 18px 30px; background-color: #090d1c; background-image: linear-gradient(#090d1c, #090d1c); border-top: 1px solid #1f2937; text-align: center; border-radius: 0 0 14px 14px;">
                  <p style="margin: 0; color: #9ca3af; font-size: 12px; line-height: 1.5;">
                    Tech Zone Computer Solutions &bull; support@techzone.lk &bull; 077 123 4567
                  </p>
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

export default orderConfirmationTemplate;
