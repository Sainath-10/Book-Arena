/**
 * Book Arena platform commission.
 *
 * The customer pays exactly the booking amount. The commission is carved out of
 * the host's share, never added on top, so:
 *   platformFee = bookingAmount * 4%
 *   hostNetAmount = bookingAmount - platformFee
 *
 * No payment is collected online yet, so these numbers are accounting values
 * stored as a snapshot on the booking, not money that has changed hands.
 */
export const PLATFORM_COMMISSION_PERCENT = 4;

export function computeFeeSplit(pricePaise) {
  const amount = Math.max(0, Math.round(Number(pricePaise) || 0));
  const platformFeePaise = Math.round((amount * PLATFORM_COMMISSION_PERCENT) / 100);

  return {
    commissionPercent: PLATFORM_COMMISSION_PERCENT,
    platformFeePaise,
    hostNetAmountPaise: amount - platformFeePaise,
  };
}
