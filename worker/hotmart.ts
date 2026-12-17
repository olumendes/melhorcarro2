import type { SubscriptionStatus } from "../shared/subscription";

export interface HotmartNotice {
  eventId: string;
  event: string;
  email: string;
  legacyStatus: string;
  subscriberCode: string;
  nextStatus: SubscriptionStatus | null;
}

export function mapHotmartStatus(
  event: string,
  legacyStatus: string,
): SubscriptionStatus | null {
  const name = event.trim().toUpperCase().replace(/\s+/g, "_");
  const legacy = legacyStatus.trim().toLowerCase();

  const approvedEvents = new Set([
    "PURCHASE_APPROVED",
    "PURCHASE_COMPLETE",
    "PURCHASE_COMPLETED",
    "SUBSCRIPTION_REACTIVATION",
  ]);
  const canceledEvents = new Set([
    "PURCHASE_CANCELED",
    "PURCHASE_CANCELLED",
    "PURCHASE_REFUNDED",
    "PURCHASE_CHARGEBACK",
    "PURCHASE_PROTEST",
    "SUBSCRIPTION_CANCELLATION",
  ]);
  const delayedEvents = new Set([
    "PURCHASE_DELAYED",
    "PURCHASE_OVERDUE",
    "SUBSCRIPTION_PAYMENT_OVERDUE",
  ]);

  if (approvedEvents.has(name)) return "active";
  if (canceledEvents.has(name)) return "canceled";
  if (delayedEvents.has(name)) return "past_due";
  if (["approved", "completed", "complete", "active"].includes(legacy)) return "active";
  if (["canceled", "cancelled", "refunded", "chargeback", "dispute"].includes(legacy)) {
    return "canceled";
  }
  if (["delayed", "overdue", "expired", "past_due"].includes(legacy)) return "past_due";
  return null;
}

function pickString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export function parseHotmartBody(body: Record<string, unknown>): HotmartNotice {
  const data = (body.data && typeof body.data === "object" ? body.data : {}) as Record<string, unknown>;
  const buyer = (data.buyer && typeof data.buyer === "object" ? data.buyer : {}) as Record<string, unknown>;
  const purchase = (data.purchase && typeof data.purchase === "object" ? data.purchase : {}) as Record<string, unknown>;
  const purchaseBuyer = (purchase.buyer && typeof purchase.buyer === "object" ? purchase.buyer : {}) as Record<string, unknown>;
  const subscription = (data.subscription && typeof data.subscription === "object" ? data.subscription : {}) as Record<string, unknown>;
  const subscriber = (subscription.subscriber && typeof subscription.subscriber === "object"
    ? subscription.subscriber
    : data.subscriber && typeof data.subscriber === "object"
      ? data.subscriber
      : {}) as Record<string, unknown>;

  const event = pickString(body.event, body.event_name);
  const legacyStatus = pickString(body.status, purchase.status, subscription.status);
  const email = pickString(
    buyer.email,
    purchaseBuyer.email,
    subscriber.email,
    data.email,
    body.email,
    body.buyer_email,
  ).toLowerCase();

  return {
    eventId: pickString(body.id, purchase.transaction, body.transaction) || crypto.randomUUID(),
    event: event || legacyStatus || "desconhecido",
    email,
    legacyStatus,
    subscriberCode: pickString(subscriber.code, data.subscriber_code, body.subscriber_code),
    nextStatus: mapHotmartStatus(event, legacyStatus),
  };
}
