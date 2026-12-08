// "10% OFF", "10% OFF up to ₹50" or "₹30 OFF" for a coupon (same wording everywhere it is shown)
export function couponTitle(c, t) {
  if (c.type === "percent") return c.maxDiscount > 0 ? t("couponPercentOffUpTo", { n: c.value, max: c.maxDiscount }) : t("couponPercentOff", { n: c.value });
  return t("couponFlatOff", { n: c.value });
}
