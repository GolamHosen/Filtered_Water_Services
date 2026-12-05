export type WhatsappProvider = "meta_cloud" | "callmebot" | "twilio" | "webhook" | "none";

export type WhatsappSendResult = {
  ok: boolean;
  status: "sent" | "failed" | "simulated" | "skipped";
  provider: Exclude<WhatsappProvider, "none"> | "simulated";
  recipient: string;
  providerMessageId: string;
  error: string;
};

type InternalConfig =
  | {
      provider: "meta_cloud";
      token: string;
      phoneNumberId: string;
      version: string;
      templateName: string;
      templateLang: string;
      useTemplate: boolean;
    }
  | { provider: "callmebot"; apiKey: string }
  | { provider: "twilio"; accountSid: string; authToken: string; from: string }
  | { provider: "webhook"; url: string; token: string }
  | { provider: "none" };

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/**
 * Normalize a local BD mobile or international number into digits-only E.164
 * without leading "+" (e.g. "01712345678" -> "8801712345678").
 */
export function normalizeWhatsappNumber(input: string | null | undefined): string | null {
  if (!input) return null;
  const cleaned = input
    .trim()
    .replace(/^whatsapp:/i, "")
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .replace(/[\s\-()+]/g, "");

  if (/^01[3-9]\d{8}$/.test(cleaned)) return `88${cleaned}`;
  if (/^8801[3-9]\d{8}$/.test(cleaned)) return cleaned;
  if (/^[1-9]\d{9,14}$/.test(cleaned)) return cleaned;
  return null;
}

/** Build a manual wa.me fallback link with pre-filled order message. */
export function buildWhatsappShareUrl(phone: string | null | undefined, message: string): string | null {
  const digits = normalizeWhatsappNumber(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

function readConfig(): InternalConfig {
  const forced = (process.env.WHATSAPP_PROVIDER || "").trim().toLowerCase();

  const metaToken = (process.env.WHATSAPP_CLOUD_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || "").trim();
  const metaPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
  const callmebotKey = (process.env.CALLMEBOT_API_KEY || process.env.WHATSAPP_CALLMEBOT_API_KEY || "").trim();
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || "").trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || "").trim();
  const twilioFrom = (process.env.TWILIO_WHATSAPP_FROM || "").trim();
  const webhookUrl = (process.env.WHATSAPP_WEBHOOK_URL || "").trim();

  if (forced === "meta_cloud" || (!forced && metaToken && metaPhoneId)) {
    if (metaToken && metaPhoneId) {
      return {
        provider: "meta_cloud",
        token: metaToken,
        phoneNumberId: metaPhoneId,
        version: (process.env.WHATSAPP_API_VERSION || "v21.0").trim(),
        templateName: (process.env.WHATSAPP_TEMPLATE_NAME || "").trim(),
        templateLang: (process.env.WHATSAPP_TEMPLATE_LANG || "en_US").trim(),
        useTemplate: process.env.WHATSAPP_USE_TEMPLATE === "true",
      };
    }
  }

  if (forced === "callmebot" || (!forced && callmebotKey)) {
    if (callmebotKey) return { provider: "callmebot", apiKey: callmebotKey };
  }

  if (forced === "twilio" || (!forced && twilioSid && twilioToken && twilioFrom)) {
    if (twilioSid && twilioToken && twilioFrom) {
      return { provider: "twilio", accountSid: twilioSid, authToken: twilioToken, from: twilioFrom };
    }
  }

  if (forced === "webhook" || (!forced && webhookUrl)) {
    if (webhookUrl) {
      return {
        provider: "webhook",
        url: webhookUrl,
        token: (process.env.WHATSAPP_WEBHOOK_TOKEN || "").trim(),
      };
    }
  }

  return { provider: "none" };
}

const PROVIDER_LABELS: Record<WhatsappProvider, string> = {
  meta_cloud: "Meta WhatsApp Cloud API (অফিশিয়াল)",
  callmebot: "CallMeBot WhatsApp API",
  twilio: "Twilio WhatsApp API",
  webhook: "কাস্টম WhatsApp Webhook",
  none: "সিমুলেটেড মোড (API সংযুক্ত নয়)",
};

/** Safe non-secret summary for the admin Settings and Notifications UI. */
export function getWhatsappPublicStatus() {
  const cfg = readConfig();
  return {
    provider: cfg.provider,
    label: PROVIDER_LABELS[cfg.provider],
    configured: cfg.provider !== "none",
    fallbackAdminNumber: normalizeWhatsappNumber(process.env.ADMIN_WHATSAPP_NUMBER) ?? "",
  };
}

function safeErr(err: unknown, secrets: string[] = []): string {
  let msg = err instanceof Error ? err.message : "নেটওয়ার্ক বা সার্ভার ত্রুটি";
  msg = msg.replace(/\?[^\s]+/g, "?[redacted]");
  for (const s of secrets) {
    if (s) msg = msg.split(s).join("[redacted]");
  }
  return msg.slice(0, 300);
}

async function sendViaMetaCloud(
  cfg: Extract<InternalConfig, { provider: "meta_cloud" }>,
  toDigits: string,
  message: string,
  templateParams: string[] = [],
): Promise<WhatsappSendResult> {
  const endpoint = `https://graph.facebook.com/${cfg.version}/${cfg.phoneNumberId}/messages`;

  const postPayload = async (body: Record<string, unknown>) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => ({}))) as {
      messages?: { id?: string }[];
      error?: { message?: string; code?: number; error_subcode?: number };
    };
    return { ok: res.ok, status: res.status, json };
  };

  const buildTemplatePayload = () => ({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: toDigits,
    type: "template",
    template: {
      name: cfg.templateName,
      language: { code: cfg.templateLang },
      ...(templateParams.length > 0
        ? {
            components: [
              {
                type: "body",
                parameters: templateParams.map((t) => ({ type: "text", text: t.slice(0, 1024) })),
              },
            ],
          }
        : {}),
    },
  });

  try {
    if (cfg.useTemplate && cfg.templateName) {
      const tpl = await postPayload(buildTemplatePayload());
      if (tpl.ok) {
        return {
          ok: true,
          status: "sent",
          provider: "meta_cloud",
          recipient: toDigits,
          providerMessageId: tpl.json.messages?.[0]?.id ?? "",
          error: "",
        };
      }
      return {
        ok: false,
        status: "failed",
        provider: "meta_cloud",
        recipient: toDigits,
        providerMessageId: "",
        error: `Meta API (${tpl.json.error?.code ?? tpl.status}): ${tpl.json.error?.message ?? "অনুরোধ ব্যর্থ"}`.slice(0, 300),
      };
    }

    const first = await postPayload({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: toDigits,
      type: "text",
      text: { preview_url: false, body: message },
    });

    if (first.ok) {
      return {
        ok: true,
        status: "sent",
        provider: "meta_cloud",
        recipient: toDigits,
        providerMessageId: first.json.messages?.[0]?.id ?? "",
        error: "",
      };
    }

    // Outside the 24h customer-service window, Meta requires an approved template (code 131047).
    const errCode = first.json.error?.code;
    const errMsg = first.json.error?.message ?? "";
    if (cfg.templateName && (errCode === 131047 || /24\s*hour|re-engagement/i.test(errMsg))) {
      const tpl = await postPayload(buildTemplatePayload());
      if (tpl.ok) {
        return {
          ok: true,
          status: "sent",
          provider: "meta_cloud",
          recipient: toDigits,
          providerMessageId: tpl.json.messages?.[0]?.id ?? "",
          error: "",
        };
      }
      return {
        ok: false,
        status: "failed",
        provider: "meta_cloud",
        recipient: toDigits,
        providerMessageId: "",
        error: `Meta Template (${tpl.json.error?.code ?? tpl.status}): ${tpl.json.error?.message ?? "অনুরোধ ব্যর্থ"}`.slice(0, 300),
      };
    }

    return {
      ok: false,
      status: "failed",
      provider: "meta_cloud",
      recipient: toDigits,
      providerMessageId: "",
      error: `Meta API (${errCode ?? first.status}): ${errMsg || "পাঠানো যায়নি"}`.slice(0, 300),
    };
  } catch (err) {
    return {
      ok: false,
      status: "failed",
      provider: "meta_cloud",
      recipient: toDigits,
      providerMessageId: "",
      error: safeErr(err, [cfg.token]),
    };
  }
}

async function sendViaCallMeBot(
  cfg: Extract<InternalConfig, { provider: "callmebot" }>,
  toDigits: string,
  message: string,
): Promise<WhatsappSendResult> {
  try {
    const url = `https://api.callmebot.com/whatsapp.php?source=web&phone=${encodeURIComponent(`+${toDigits}`)}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(8000) });
    const raw = (await res.text().catch(() => "")).trim();
    const plain = raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const hasFailure =
      !res.ok ||
      res.status === 203 ||
      /(^|\b)(error|invalid|not activated|rejected|expired|blocked)(\b|$)/i.test(plain);
    const ok = !hasFailure;
    return {
      ok,
      status: ok ? "sent" : "failed",
      provider: "callmebot",
      recipient: toDigits,
      providerMessageId: "",
      error: ok ? "" : `CallMeBot (${res.status}): ${plain.slice(0, 220) || "ব্যর্থ"}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: "failed",
      provider: "callmebot",
      recipient: toDigits,
      providerMessageId: "",
      error: safeErr(err, [cfg.apiKey]),
    };
  }
}

async function sendViaTwilio(
  cfg: Extract<InternalConfig, { provider: "twilio" }>,
  toDigits: string,
  message: string,
): Promise<WhatsappSendResult> {
  try {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.accountSid)}/Messages.json`;
    const fromVal = cfg.from.startsWith("whatsapp:") ? cfg.from : `whatsapp:+${cfg.from.replace(/^\+/, "")}`;
    const auth = Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString("base64");
    const params = new URLSearchParams({
      From: fromVal,
      To: `whatsapp:+${toDigits}`,
      Body: message,
    });
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string; code?: number };
    return {
      ok: res.ok,
      status: res.ok ? "sent" : "failed",
      provider: "twilio",
      recipient: toDigits,
      providerMessageId: json.sid ?? "",
      error: res.ok ? "" : `Twilio (${json.code ?? res.status}): ${json.message ?? "ব্যর্থ"}`.slice(0, 300),
    };
  } catch (err) {
    return {
      ok: false,
      status: "failed",
      provider: "twilio",
      recipient: toDigits,
      providerMessageId: "",
      error: safeErr(err, [cfg.authToken]),
    };
  }
}

async function sendViaWebhook(
  cfg: Extract<InternalConfig, { provider: "webhook" }>,
  toDigits: string,
  message: string,
  meta?: Record<string, unknown>,
): Promise<WhatsappSendResult> {
  try {
    const hasPlaceholders = cfg.url.includes("{to}") || cfg.url.includes("{message}");
    const headers: Record<string, string> = {};
    if (cfg.token) {
      headers.Authorization = `Bearer ${cfg.token}`;
      headers["X-Webhook-Secret"] = cfg.token;
    }

    const res = hasPlaceholders
      ? await fetch(
          cfg.url.replace("{to}", encodeURIComponent(toDigits)).replace("{message}", encodeURIComponent(message)),
          { method: "GET", headers, signal: AbortSignal.timeout(8000) },
        )
      : await fetch(cfg.url, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ event: "new_order", to: toDigits, toE164: `+${toDigits}`, message, ...meta }),
          signal: AbortSignal.timeout(8000),
        });

    const text = (await res.text().catch(() => "")).trim();
    let msgId = "";
    try {
      const parsed = JSON.parse(text) as { id?: string; messageId?: string };
      msgId = String(parsed.id ?? parsed.messageId ?? "");
    } catch {
      // plain-text webhook response
    }

    return {
      ok: res.ok,
      status: res.ok ? "sent" : "failed",
      provider: "webhook",
      recipient: toDigits,
      providerMessageId: msgId,
      error: res.ok ? "" : `Webhook (${res.status}): ${text.slice(0, 200) || "ব্যর্থ"}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: "failed",
      provider: "webhook",
      recipient: toDigits,
      providerMessageId: "",
      error: safeErr(err, [cfg.token]),
    };
  }
}

/** Send a WhatsApp message using whichever provider is configured in environment variables. */
export async function sendWhatsappMessage(input: {
  to: string;
  message: string;
  templateParams?: string[];
  meta?: Record<string, unknown>;
}): Promise<WhatsappSendResult> {
  const digits = normalizeWhatsappNumber(input.to);
  const cfg = readConfig();

  if (!digits) {
    return {
      ok: false,
      status: "skipped",
      provider: cfg.provider === "none" ? "simulated" : cfg.provider,
      recipient: input.to.trim(),
      providerMessageId: "",
      error: "সঠিক হোয়াটসঅ্যাপ নম্বর দেওয়া হয়নি (যেমন 01XXXXXXXXX বা 8801XXXXXXXXX)।",
    };
  }

  switch (cfg.provider) {
    case "meta_cloud":
      return sendViaMetaCloud(cfg, digits, input.message, input.templateParams);
    case "callmebot":
      return sendViaCallMeBot(cfg, digits, input.message);
    case "twilio":
      return sendViaTwilio(cfg, digits, input.message);
    case "webhook":
      return sendViaWebhook(cfg, digits, input.message, input.meta);
    case "none":
      return {
        ok: true,
        status: "simulated",
        provider: "simulated",
        recipient: digits,
        providerMessageId: "",
        error: "",
      };
  }
}
