import User from "../models/User.js";
import Order from "../models/Order.js";
import { sendMail } from "./mailer.js";
import { buildReceipt, receiptEmail } from "./receipt.js";

// The receipt of an order as it is now, with the customer's name and the shop names filled in
export async function receiptFor(order) {
  const vendorIds = [...new Set((order.items || []).map(i => String(i.vendor)))];
  const [customer, shopDocs] = await Promise.all([
    User.findById(order.customer).select("name phone"),
    User.find({ _id: { $in: vendorIds } }).select("shopName name")
  ]);
  const shops = Object.fromEntries(shopDocs.map(u => [String(u._id), u.shopName || u.name]));
  return buildReceipt(order, { customer: { name: customer?.name, phone: customer?.phone }, shops });
}

// Email the receipt (in the customer's language) when they allow email. Sent when the order is placed (pay on delivery)
// and again when it is delivered and paid. Failures are logged and never block the order.
export async function emailReceipt(orderId) {
  const order = await Order.findById(orderId);
  if (!order) return;
  const customer = await User.findById(order.customer).select("email isActive notifyPrefs");
  if (!customer?.email || customer.isActive === false || customer.notifyPrefs?.email === false) return;
  const mail = receiptEmail(await receiptFor(order), customer.notifyPrefs?.lang || "en");
  await sendMail({ to: customer.email, ...mail });
}
export const emailReceiptAsync = orderId => emailReceipt(orderId).catch(e => console.error("[receipt mail]", e.message));
