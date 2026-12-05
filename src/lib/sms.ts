import { db } from "@/db";
import { smsLog } from "@/db/schema";

/**
 * SMS gateway adapter.
 * Set SMS_API_URL to your Bangladeshi bulk-SMS provider's HTTP GET endpoint using the
 * placeholders {to} and {message}, e.g.
 *   https://api.example.com/send?token=XXXX&to={to}&message={message}
 * Without it, messages are only recorded in sms_log (status "simulated").
 */
export function smsConfigured() {
  return Boolean(process.env.SMS_API_URL);
}

export async function sendSms(phone: string, message: string, kind = "general"): Promise<boolean> {
  let status = "simulated";
  const url = process.env.SMS_API_URL;
  if (url) {
    try {
      const target = url
        .replace("{to}", encodeURIComponent(phone))
        .replace("{message}", encodeURIComponent(message));
      const res = await fetch(target, { method: "GET", signal: AbortSignal.timeout(8000) });
      status = res.ok ? "sent" : "failed";
    } catch {
      status = "failed";
    }
  }
  try {
    await db.insert(smsLog).values({ phone, message, kind, status });
  } catch {
    // logging must never break the main flow
  }
  return status !== "failed";
}
