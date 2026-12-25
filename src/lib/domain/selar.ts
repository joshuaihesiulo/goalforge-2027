// Parses the flexible payload shapes Selar webhooks may use. The live
// contract is confirmed against a real test webhook before launch (see README).

export type SelarEventKind = "paid" | "refunded" | "failed" | "ignored";

export interface SelarEvent {
  eventId: string;
  eventType: string;
  kind: SelarEventKind;
  reference: string | null;
  transactionId: string | null;
  email: string | null;
  userId: string | null;
  amount: number | string | null;
  currency: string | null;
}

type Rec = Record<string, unknown>;

function asRecord(value: unknown): Rec | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Rec) : null;
}

function readString(record: Rec | null, keys: string[]): string | null {
  if (!record) return null;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

function readAmount(record: Rec | null, keys: string[]): number | string | null {
  if (!record) return null;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return value.trim();
  }
  return null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function classify(eventType: string, statusHint: string): SelarEventKind {
  const type = eventType.toLowerCase();
  const status = statusHint.toLowerCase();

  if (/refund|chargeback|reversal|dispute/.test(type)) return "refunded";
  if (/refund|chargeback|reversed/.test(status) && !/refund.*fail/.test(type)) {
    if (!/fail|cancel|abandon|expire|declin|void/.test(type)) return "refunded";
  }
  if (/fail|cancel|abandon|expire|declin|void/.test(type)) return "failed";
  if (/paid|success|complete|settle|approved|sale|purchase|subscription/.test(type)) {
    if (/fail|cancel|declin|void|expire/.test(status)) return "failed";
    return "paid";
  }
  if (/^(paid|successful|success|completed|complete|settled|approved)$/.test(status)) return "paid";
  if (/^(failed|cancelled|canceled|declined|expired|abandoned)$/.test(status)) return "failed";
  return "ignored";
}

export function extractSelarEvent(payload: unknown, fallbackId: string): SelarEvent {
  const root = asRecord(payload) ?? {};
  const eventObj = asRecord(root.event);
  const data = asRecord(root.data) ?? eventObj ?? root;
  const meta =
    asRecord(data.meta) ??
    asRecord(data.metadata) ??
    asRecord(root.meta) ??
    asRecord(root.metadata) ??
    null;
  const customer = asRecord(data.customer) ?? asRecord(root.customer) ?? null;
  const buyer = asRecord(data.buyer) ?? null;

  const eventType =
    readString(root, ["type", "event_type", "eventType", "event", "name"]) ??
    readString(eventObj, ["type", "name"]) ??
    readString(data, ["event_type", "eventType", "type"]) ??
    "";

  const statusHint =
    readString(data, ["status", "payment_status", "paymentStatus", "state"]) ??
    readString(root, ["status"]) ??
    "";

  const eventId =
    readString(root, ["id", "event_id", "eventId"]) ??
    readString(eventObj, ["id", "event_id"]) ??
    readString(data, ["event_id", "eventId"]) ??
    fallbackId;

  const reference =
    readString(data, [
      "reference",
      "reference_id",
      "referenceId",
      "checkout_reference",
      "transaction_reference",
      "merchant_reference",
      "order_reference",
      "tx_ref",
    ]) ??
    readString(meta, ["ref", "reference", "reference_id", "referenceId", "checkout_reference"]) ??
    readString(root, ["reference", "reference_id", "tx_ref"]);

  const transactionId =
    readString(data, ["transaction_id", "transactionId", "sale_id", "saleId", "payment_id", "paymentId", "id"]) ??
    readString(eventObj, ["transaction_id", "id"]);

  const email =
    readString(customer, ["email"]) ??
    readString(buyer, ["email"]) ??
    readString(data, ["customer_email", "email", "buyer_email"]) ??
    readString(meta, ["email", "customer_email"]) ??
    readString(root, ["customer_email", "email"]);

  const rawUserId = readString(meta, ["user_id", "userId"]) ?? readString(data, ["user_id", "userId"]) ?? readString(root, ["user_id", "userId"]);
  const userId = rawUserId && UUID_RE.test(rawUserId) ? rawUserId : null;

  const amount = readAmount(data, ["amount", "amount_paid", "amount_total", "total", "price", "charged_amount"]) ?? readAmount(root, ["amount"]);

  const currency = readString(data, ["currency", "currency_code", "currencyCode"]) ?? readString(meta, ["currency"]) ?? readString(root, ["currency"]);

  const kind = classify(eventType, statusHint);

  return {
    eventId: eventId.slice(0, 200),
    eventType: (eventType || statusHint || "unknown").slice(0, 120),
    kind: eventType || statusHint ? kind : "ignored",
    reference: reference ? reference.slice(0, 160) : null,
    transactionId: transactionId ? transactionId.slice(0, 200) : null,
    email: email ? email.toLowerCase().slice(0, 254) : null,
    userId,
    amount,
    currency: currency ? currency.toUpperCase().slice(0, 12) : null,
  };
}

/**
 * Compares a Selar amount with the configured price in minor units.
 * When no price is configured, or the payload provides no amount, the check
 * passes. Accepts integer minor units or major units with up to two decimals.
 */
export function selarAmountMatches(amount: number | string | null | undefined, expectedMinor: number | null | undefined): boolean {
  if (expectedMinor === null || expectedMinor === undefined) return true;
  if (amount === null || amount === undefined || amount === "") return true;
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) return false;
  if (Number.isInteger(value) && !String(amount).includes(".")) {
    return value === expectedMinor || Math.round(value * 100) === expectedMinor;
  }
  return Math.round(value * 100) === expectedMinor;
}

/** Selar amounts are stored as minor units when we can infer them safely. */
export function selarAmountToMinor(amount: number | string | null | undefined): number | null {
  if (amount === null || amount === undefined || amount === "") return null;
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) return null;
  if (Number.isInteger(value) && !String(amount).includes(".")) return value;
  return Math.round(value * 100);
}
