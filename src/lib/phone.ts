/**
 * Canonical phone number normalizer.
 * Anchors `customers.phone`, `orders.customer_phone`, and `customer_wallets.phone`
 * to a single deterministic E.164 format (defaulting to Bangladesh +880).
 */
export function normalizePhone(
  rawInput: string,
  defaultCountryCode = process.env.DEFAULT_PHONE_COUNTRY_CODE ?? "+880"
): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Phone number is required");
  }

  // Strip spaces, dashes, parentheses, dots
  let cleaned = trimmed.replace(/[\s\-().]/g, "");

  // Convert leading 00 international prefix to +
  if (cleaned.startsWith("00")) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  const normalizedCc = defaultCountryCode.startsWith("+")
    ? defaultCountryCode
    : `+${defaultCountryCode}`;
  const ccDigits = normalizedCc.slice(1);

  if (cleaned.startsWith("+")) {
    const digits = cleaned.slice(1).replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) {
      throw new Error("Invalid international phone number length");
    }
    return `+${digits}`;
  }

  const digits = cleaned.replace(/\D/g, "");

  // Already starts with country code digits (e.g. 8801712345678)
  if (digits.startsWith(ccDigits) && digits.length >= ccDigits.length + 8) {
    return `+${digits}`;
  }

  // Local leading 0 (e.g. 01712345678 -> +8801712345678)
  if (digits.startsWith("0") && digits.length >= 9 && digits.length <= 12) {
    return `${normalizedCc}${digits.slice(1)}`;
  }

  // Local without leading 0 (e.g. 1712345678 -> +8801712345678)
  if (digits.length >= 8 && digits.length <= 11) {
    return `${normalizedCc}${digits}`;
  }

  throw new Error("Invalid phone number format");
}
