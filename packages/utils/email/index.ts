import nodemailer from 'nodemailer';

let cachedTransporter: ReturnType<typeof nodemailer.createTransport> | null =
  null;

const getTransporter = (): ReturnType<
  typeof nodemailer.createTransport
> | null => {
  if (cachedTransporter) return cachedTransporter;

  const user = process.env.SMTP_USER?.trim();
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 465;

  if (!user || !pass) {
    console.warn(
      '[Email] SMTP_USER or SMTP_PASS is missing. Skipping email dispatch.',
    );
    return null;
  }

  cachedTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    service: process.env.SMTP_SERVICE,
    auth: {
      user,
      pass,
    },
  });

  return cachedTransporter;
};

const escapeHtml = (value: unknown): string => {
  const str = String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const formatCurrency = (amount: unknown): string => {
  const num = Number(amount ?? 0);
  return `$${(Number.isFinite(num) ? num : 0).toFixed(2)}`;
};

const shortOrderRef = (id: string): string => `#${id.slice(-8).toUpperCase()}`;

export const sendHtmlEmail = async (
  to: string,
  subject: string,
  html: string,
): Promise<boolean> => {
  try {
    if (!to) return false;
    const transporter = getTransporter();
    if (!transporter) return false;

    await transporter.sendMail({
      from: `HashCart <${process.env.SMTP_USER?.trim()}>`,
      to,
      subject,
      html,
    });

    return true;
  } catch (error: any) {
    if (error?.code === 'EAUTH' || error?.responseCode === 535) {
      console.error(
        `[Email] SMTP authentication rejected for "${process.env.SMTP_USER}" when sending "${subject}" to ${to}. Update SMTP_USER / SMTP_PASS with a valid Gmail App Password in .env.`,
      );
    } else {
      console.error(
        `[Email] Failed to send "${subject}" to ${to}:`,
        error?.message || error,
      );
    }
    return false;
  }
};

const renderEmailShell = (
  title: string,
  subtitle: string,
  bodyHtml: string,
): string => `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f6f8;padding:32px 14px;">
      <tr>
        <td align="center">
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.06);">
            <tr>
              <td align="center" style="padding:26px 28px;background-color:#111827;">
                <div style="font-size:26px;font-weight:800;color:#ffffff;letter-spacing:-0.5px;">
                  Hash<span style="color:#60a5fa;">Cart</span>
                </div>
                <div style="margin-top:6px;font-size:13px;color:#d1d5db;">
                  ${escapeHtml(subtitle)}
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px 28px;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:20px 28px;background-color:#f9fafb;border-top:1px solid #e5e7eb;">
                <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#374151;">HashCart Multi-Vendor Marketplace</p>
                <p style="margin:0;font-size:11px;color:#9ca3af;">
                  © ${new Date().getFullYear()} HashCart. This is an automated transactional notification.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

export interface EmailOrderItem {
  title?: string;
  price?: number;
  quantity?: number;
  selectedOptions?: Record<string, string>;
}

export interface EmailOrderSummary {
  id: string;
  shopName?: string;
  totalAmount: number;
  discountAmount?: number;
  couponCode?: string | null;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  items: EmailOrderItem[];
  shippingAddress?: {
    name?: string;
    street?: string;
    city?: string;
    zipCode?: string;
    country?: string;
  } | null;
}

const renderItemsRows = (items: EmailOrderItem[]): string =>
  items
    .map((item) => {
      const qty = Number(item.quantity ?? 1);
      const unitPrice = Number(item.price ?? 0);
      const lineTotal = unitPrice * qty;
      const opts =
        item.selectedOptions && Object.keys(item.selectedOptions).length > 0
          ? `<div style="font-size:11px;color:#6b7280;margin-top:2px;">${Object.entries(
              item.selectedOptions,
            )
              .map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`)
              .join(' • ')}</div>`
          : '';
      return `
        <tr>
          <td style="padding:10px 8px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#111827;">
            <strong>${escapeHtml(item.title || 'Product Item')}</strong>
            ${opts}
          </td>
          <td align="center" style="padding:10px 8px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#4b5563;">
            ${qty}
          </td>
          <td align="right" style="padding:10px 8px;border-bottom:1px solid #f1f5f9;font-size:13px;font-weight:700;color:#111827;">
            ${formatCurrency(lineTotal)}
          </td>
        </tr>`;
    })
    .join('');

const renderAddressBlock = (
  addr?: EmailOrderSummary['shippingAddress'],
): string => {
  if (!addr) return '';
  const parts = [addr.street, addr.city, addr.zipCode, addr.country]
    .filter(Boolean)
    .map((p) => escapeHtml(p));
  return `
    <div style="margin-top:20px;padding:14px 16px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#64748b;margin-bottom:6px;">
        Shipping Destination
      </div>
      ${
        addr.name
          ? `<div style="font-size:13px;font-weight:700;color:#0f172a;">${escapeHtml(addr.name)}</div>`
          : ''
      }
      <div style="font-size:12px;color:#475569;margin-top:2px;line-height:1.5;">
        ${parts.join(', ')}
      </div>
    </div>`;
};

/**
 * Buyer Order Confirmation & Consolidated Invoice Email
 */
export const sendOrderConfirmationEmail = async (params: {
  to: string;
  customerName: string;
  orders: EmailOrderSummary[];
}): Promise<boolean> => {
  const { to, customerName, orders } = params;
  if (!orders.length) return false;

  const buyerUrl = `${
    process.env.FRONTEND_URL || 'http://localhost:3000'
  }/profile?tab=orders`;

  const grandTotal = orders.reduce(
    (sum, o) => sum + Number(o.totalAmount || 0),
    0,
  );
  const totalDiscount = orders.reduce(
    (sum, o) => sum + Number(o.discountAmount || 0),
    0,
  );
  const firstOrder = orders[0];
  const isCard = firstOrder.paymentMethod.toLowerCase() !== 'cod';

  const orderSectionsHtml = orders
    .map(
      (order) => `
      <div style="margin-top:20px;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
        <div style="padding:12px 16px;background-color:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td style="font-size:13px;font-weight:700;color:#0f172a;">
                Order ${shortOrderRef(order.id)}
                ${
                  order.shopName
                    ? `<span style="font-weight:500;color:#64748b;"> • ${escapeHtml(order.shopName)}</span>`
                    : ''
                }
              </td>
              <td align="right" style="font-size:11px;font-weight:700;color:#2563eb;text-transform:uppercase;">
                ${escapeHtml(order.status)}
              </td>
            </tr>
          </table>
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:4px 8px;">
          <thead>
            <tr>
              <th align="left" style="padding:8px;font-size:11px;color:#64748b;text-transform:uppercase;border-bottom:1px solid #e2e8f0;">Item</th>
              <th align="center" style="padding:8px;font-size:11px;color:#64748b;text-transform:uppercase;border-bottom:1px solid #e2e8f0;">Qty</th>
              <th align="right" style="padding:8px;font-size:11px;color:#64748b;text-transform:uppercase;border-bottom:1px solid #e2e8f0;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${renderItemsRows(order.items || [])}
          </tbody>
        </table>
        <div style="padding:10px 16px;background-color:#f8fafc;text-align:right;font-size:13px;font-weight:700;color:#0f172a;">
          Subtotal: ${formatCurrency(order.totalAmount)}
        </div>
      </div>`,
    )
    .join('');

  const bodyHtml = `
    <h1 style="margin:0 0 10px;font-size:22px;color:#0f172a;font-weight:800;">
      Order Confirmed! 🎉
    </h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:22px;color:#475569;">
      Hi <strong>${escapeHtml(customerName)}</strong>, thank you for shopping with HashCart!
      ${
        orders.length > 1
          ? `Your checkout was split into <strong>${orders.length} vendor shipments</strong> for faster fulfillment.`
          : 'Your order has been received and sent to the store for fulfillment.'
      }
    </p>

    <div style="padding:14px 16px;background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td style="font-size:12px;color:#1e40af;">
            <strong>Payment Method:</strong> ${isCard ? 'Card Online (Stripe)' : 'Cash on Delivery'}<br/>
            <strong>Payment Status:</strong> ${escapeHtml(firstOrder.paymentStatus)}
          </td>
          <td align="right" style="font-size:18px;font-weight:800;color:#1d4ed8;">
            ${formatCurrency(grandTotal)}
          </td>
        </tr>
      </table>
      ${
        totalDiscount > 0
          ? `<div style="margin-top:6px;font-size:12px;color:#059669;font-weight:600;">Coupon Savings Applied: -${formatCurrency(totalDiscount)}</div>`
          : ''
      }
    </div>

    ${orderSectionsHtml}
    ${renderAddressBlock(firstOrder.shippingAddress)}

    <div style="margin-top:26px;text-align:center;">
      <a href="${buyerUrl}" style="display:inline-block;padding:12px 26px;background-color:#2563eb;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;border-radius:10px;">
        Track Your Order Live →
      </a>
    </div>`;

  const subject =
    orders.length > 1
      ? `HashCart Order Confirmation (${orders.length} Store Orders) — ${formatCurrency(grandTotal)}`
      : `HashCart Order Confirmed ${shortOrderRef(firstOrder.id)} — ${formatCurrency(grandTotal)}`;

  return sendHtmlEmail(
    to,
    subject,
    renderEmailShell('Order Confirmation', 'Order Invoice & Receipt', bodyHtml),
  );
};

/**
 * Merchant New Order Alert Email
 */
export const sendMerchantNewOrderEmail = async (params: {
  to: string;
  sellerName: string;
  shopName: string;
  customerName: string;
  order: EmailOrderSummary;
}): Promise<boolean> => {
  const { to, sellerName, shopName, customerName, order } = params;
  const sellerUrl = `${
    process.env.SELLER_FRONTEND_URL || 'http://localhost:3001'
  }/dashboard/orders`;

  const gross = Number(order.totalAmount || 0);
  const netShare = Math.round(gross * 0.9 * 100) / 100;
  const isCard = order.paymentMethod.toLowerCase() !== 'cod';

  const bodyHtml = `
    <h1 style="margin:0 0 10px;font-size:22px;color:#0f172a;font-weight:800;">
      New Order Received! 🛍️
    </h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:22px;color:#475569;">
      Hi <strong>${escapeHtml(sellerName)}</strong>, <strong>${escapeHtml(customerName)}</strong> just placed a new order at <strong>${escapeHtml(shopName)}</strong>.
    </p>

    <div style="padding:14px 16px;background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;margin-bottom:18px;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td style="font-size:12px;color:#065f46;">
            <strong>Order Reference:</strong> ${shortOrderRef(order.id)}<br/>
            <strong>Payment:</strong> ${isCard ? 'Paid Online (Stripe)' : 'Cash on Delivery'}<br/>
            <strong>Current Status:</strong> ${escapeHtml(order.status)}
          </td>
          <td align="right">
            <div style="font-size:11px;color:#047857;text-transform:uppercase;font-weight:700;">Net Share (90%)</div>
            <div style="font-size:20px;font-weight:800;color:#065f46;">${formatCurrency(netShare)}</div>
            <div style="font-size:11px;color:#6b7280;">Gross: ${formatCurrency(gross)}</div>
          </td>
        </tr>
      </table>
    </div>

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e2e8f0;border-radius:10px;">
      <thead>
        <tr style="background-color:#f8fafc;">
          <th align="left" style="padding:9px 10px;font-size:11px;color:#64748b;text-transform:uppercase;border-bottom:1px solid #e2e8f0;">Item</th>
          <th align="center" style="padding:9px 10px;font-size:11px;color:#64748b;text-transform:uppercase;border-bottom:1px solid #e2e8f0;">Qty</th>
          <th align="right" style="padding:9px 10px;font-size:11px;color:#64748b;text-transform:uppercase;border-bottom:1px solid #e2e8f0;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${renderItemsRows(order.items || [])}
      </tbody>
    </table>

    ${renderAddressBlock(order.shippingAddress)}

    <div style="margin-top:26px;text-align:center;">
      <a href="${sellerUrl}" style="display:inline-block;padding:12px 26px;background-color:#2563eb;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;border-radius:10px;">
        Manage &amp; Fulfill Order →
      </a>
    </div>`;

  return sendHtmlEmail(
    to,
    `New Order ${shortOrderRef(order.id)} for ${shopName} (${formatCurrency(gross)})`,
    renderEmailShell('New Store Order', `${shopName} Merchant Alert`, bodyHtml),
  );
};

/**
 * Buyer Order Status Update Email (Processing, Shipped, Delivered, Completed)
 */
export const sendOrderStatusUpdateEmail = async (params: {
  to: string;
  customerName: string;
  order: EmailOrderSummary;
}): Promise<boolean> => {
  const { to, customerName, order } = params;
  const buyerUrl = `${
    process.env.FRONTEND_URL || 'http://localhost:3000'
  }/profile?tab=orders`;

  const statusLower = order.status.toLowerCase();
  let badgeBg = '#eff6ff';
  let badgeColor = '#1d4ed8';
  let headline = `Order ${shortOrderRef(order.id)} is now ${order.status}`;
  let description =
    'Your order fulfillment status has been updated by the merchant.';

  if (statusLower === 'processing') {
    badgeBg = '#eff6ff';
    badgeColor = '#1d4ed8';
    headline = 'Your order is being packed!';
    description =
      'The merchant has accepted your order and is preparing your items for dispatch.';
  } else if (statusLower === 'shipped') {
    badgeBg = '#eef2ff';
    badgeColor = '#4338ca';
    headline = 'Your package has been shipped! 🚚';
    description =
      'Great news! Your order has been handed over to the courier and is on its way to your delivery address.';
  } else if (statusLower === 'delivered' || statusLower === 'completed') {
    badgeBg = '#ecfdf5';
    badgeColor = '#047857';
    headline = 'Your package has been delivered! ✅';
    description =
      'Your order has been marked as delivered. You can now leave a verified buyer review on your purchased items!';
  }

  const isDelivered =
    statusLower === 'delivered' || statusLower === 'completed';

  const bodyHtml = `
    <div style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${badgeBg};color:${badgeColor};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:12px;">
      Status: ${escapeHtml(order.status)}
    </div>
    <h1 style="margin:0 0 10px;font-size:21px;color:#0f172a;font-weight:800;">
      ${escapeHtml(headline)}
    </h1>
    <p style="margin:0 0 18px;font-size:14px;line-height:22px;color:#475569;">
      Hi <strong>${escapeHtml(customerName)}</strong>, ${escapeHtml(description)}
    </p>

    <div style="padding:14px 16px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:18px;font-size:13px;color:#334155;">
      <strong>Order Reference:</strong> ${shortOrderRef(order.id)}<br/>
      ${
        order.shopName
          ? `<strong>Store:</strong> ${escapeHtml(order.shopName)}<br/>`
          : ''
      }
      <strong>Order Total:</strong> ${formatCurrency(order.totalAmount)}
    </div>

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e2e8f0;border-radius:10px;">
      <tbody>
        ${renderItemsRows(order.items || [])}
      </tbody>
    </table>

    <div style="margin-top:26px;text-align:center;">
      <a href="${buyerUrl}" style="display:inline-block;padding:12px 26px;background-color:${isDelivered ? '#059669' : '#2563eb'};color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;border-radius:10px;">
        ${isDelivered ? '★ Rate & Review Purchased Items' : 'View Live Order Tracker →'}
      </a>
    </div>`;

  return sendHtmlEmail(
    to,
    `Order ${shortOrderRef(order.id)} Update: ${order.status}`,
    renderEmailShell(
      'Order Status Update',
      'Live Order Tracking Alert',
      bodyHtml,
    ),
  );
};

/**
 * Order Cancellation Notification Email (Buyer & Seller)
 */
export const sendOrderCancelledEmail = async (params: {
  to: string;
  recipientName: string;
  recipientRole: 'buyer' | 'seller';
  order: EmailOrderSummary;
  cancelledBy: 'buyer' | 'seller';
}): Promise<boolean> => {
  const { to, recipientName, recipientRole, order, cancelledBy } = params;
  const linkUrl =
    recipientRole === 'buyer'
      ? `${process.env.FRONTEND_URL || 'http://localhost:3000'}/profile?tab=orders`
      : `${process.env.SELLER_FRONTEND_URL || 'http://localhost:3001'}/dashboard/orders`;

  const bodyHtml = `
    <div style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:#fef2f2;color:#b91c1c;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:12px;">
      Order Cancelled
    </div>
    <h1 style="margin:0 0 10px;font-size:21px;color:#0f172a;font-weight:800;">
      Order ${shortOrderRef(order.id)} Has Been Cancelled
    </h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:22px;color:#475569;">
      Hi <strong>${escapeHtml(recipientName)}</strong>,
      ${
        recipientRole === 'buyer'
          ? `order <strong>${shortOrderRef(order.id)}</strong>${order.shopName ? ` from <strong>${escapeHtml(order.shopName)}</strong>` : ''} has been cancelled (${cancelledBy === 'buyer' ? 'as requested by you' : 'by the store'}).`
          : `order <strong>${shortOrderRef(order.id)}</strong> for <strong>${escapeHtml(order.shopName || 'your store')}</strong> was cancelled by the ${cancelledBy === 'buyer' ? 'customer' : 'merchant'}, and reserved item stock has been automatically restored.`
      }
    </p>

    <div style="padding:14px 16px;background-color:#fef2f2;border:1px solid #fecaca;border-radius:10px;font-size:13px;color:#7f1d1d;">
      <strong>Order Total:</strong> ${formatCurrency(order.totalAmount)}<br/>
      <strong>Payment Method:</strong> ${escapeHtml(order.paymentMethod)} (${escapeHtml(order.paymentStatus)})
    </div>

    <div style="margin-top:26px;text-align:center;">
      <a href="${linkUrl}" style="display:inline-block;padding:12px 26px;background-color:#111827;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;border-radius:10px;">
        View Order Details
      </a>
    </div>`;

  return sendHtmlEmail(
    to,
    `Order ${shortOrderRef(order.id)} Cancelled`,
    renderEmailShell('Order Cancelled', 'Order Notification', bodyHtml),
  );
};
