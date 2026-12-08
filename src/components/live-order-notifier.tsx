"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { bn, fmtDate, fmtDateTime, labelOf, NOTIFICATION_STATUS, SLOTS, taka, toneOf } from "@/lib/constants";

function subscribeSoundStore(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("ww-sound-change", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("ww-sound-change", cb);
  };
}

function getSoundSnapshot() {
  try {
    return window.localStorage.getItem("ww_order_sound") !== "off";
  } catch {
    return true;
  }
}

const getSoundServerSnapshot = () => true;

type LiveFeedItem = {
  notifId: number;
  orderId: number;
  notifStatus: string;
  createdAt: string | Date;
  deliveryDate: string;
  slot: string;
  jars: number;
  total: number;
  depositDue: number;
  orderStatus: string;
  notes: string;
  customerId: number;
  customerName: string;
  institutionName: string;
  customerPhone: string;
  address: string;
  areaName: string;
  whatsapp: {
    status: string;
    provider: string;
    recipient: string;
    error: string;
    shareUrl: string | null;
  };
};

function playOrderChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 gentle chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.3);
    });
    setTimeout(() => void ctx.close().catch(() => {}), 800);
  } catch {
    // Autoplay policy may block before user interaction.
  }
}

/**
 * Header live order bell + real-time SSE listener + toast alert cards.
 * Triggers router.refresh() whenever new orders or WhatsApp delivery updates arrive.
 */
export function LiveOrderNotifier({ initialUnread }: { initialUnread: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [liveState, setLiveState] = useState<"connecting" | "live" | "reconnecting">("connecting");
  const [unreadOverride, setUnreadOverride] = useState<{ base: number; delta: number }>({ base: initialUnread, delta: 0 });
  const [recent, setRecent] = useState<LiveFeedItem[]>([]);
  const [toasts, setToasts] = useState<LiveFeedItem[]>([]);
  const soundOn = useSyncExternalStore(subscribeSoundStore, getSoundSnapshot, getSoundServerSnapshot);
  const [busyOrder, setBusyOrder] = useState<number | null>(null);

  const seenOrdersRef = useRef<Set<number>>(new Set());
  const latestNotifIdRef = useRef<number>(0);
  const initialUnreadRef = useRef(initialUnread);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Sync baseline when server prop updates after router.refresh()
  const displayUnread = Math.max(0, unreadOverride.base === initialUnread ? initialUnread + unreadOverride.delta : initialUnread);

  const loadRecent = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications?limit=8", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { unreadCount?: number; notifications?: LiveFeedItem[] };
      const base = initialUnreadRef.current;
      if (typeof data.unreadCount === "number") {
        setUnreadOverride({ base, delta: data.unreadCount - base });
      }
      if (Array.isArray(data.notifications)) {
        setRecent(data.notifications);
        for (const n of data.notifications) {
          seenOrdersRef.current.add(n.orderId);
          if (n.notifId > latestNotifIdRef.current) latestNotifIdRef.current = n.notifId;
        }
      }
    } catch {
      // Ignore transient network failures.
    }
  }, []);

  useEffect(() => {
    initialUnreadRef.current = initialUnread;
  }, [initialUnread]);

  useEffect(() => {
    let closed = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const handleIncomingItems = (items: LiveFeedItem[], notifyBrowser: boolean) => {
      const incoming = items.filter((item) => !seenOrdersRef.current.has(item.orderId));
      for (const item of items) {
        seenOrdersRef.current.add(item.orderId);
        if (item.notifId > latestNotifIdRef.current) latestNotifIdRef.current = item.notifId;
      }
      if (incoming.length === 0) return;

      setToasts((prev) => [...incoming.slice().reverse(), ...prev].slice(0, 4));
      setRecent((prev) => {
        const merged = [...incoming.slice().reverse(), ...prev];
        const unique = new Map<number, LiveFeedItem>();
        for (const x of merged) {
          if (!unique.has(x.notifId)) unique.set(x.notifId, x);
        }
        return [...unique.values()].slice(0, 8);
      });
      setUnreadOverride((cur) => ({ ...cur, delta: cur.delta + incoming.length }));

      if (getSoundSnapshot()) playOrderChime();
      if (notifyBrowser && typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
        const newest = incoming[incoming.length - 1];
        const who = newest.institutionName || newest.customerName;
        try {
          new Notification(`নতুন পানির অর্ডার #${newest.orderId}`, {
            body: `${who} (${newest.customerPhone}) — ${newest.jars}টি জার • ${taka(newest.total)}`,
          });
        } catch {
          // Ignore Notification constructor issues on mobile browsers.
        }
      }

      router.refresh();
    };

    const connect = () => {
      if (closed) return;
      const after = latestNotifIdRef.current;
      const url = after > 0 ? `/api/admin/orders/stream?afterId=${after}` : "/api/admin/orders/stream";
      es = new EventSource(url);

      es.addEventListener("connected", (e) => {
        setLiveState("live");
        try {
          const payload = JSON.parse((e as MessageEvent).data) as { latestNotifId?: number };
          if (payload.latestNotifId && payload.latestNotifId > latestNotifIdRef.current) {
            latestNotifIdRef.current = payload.latestNotifId;
          }
        } catch {
          // Ignore malformed payload.
        }
        void loadRecent();
      });

      es.addEventListener("new_order", (e) => {
        try {
          const payload = JSON.parse((e as MessageEvent).data) as { items?: LiveFeedItem[]; latestNotifId?: number };
          if (payload.latestNotifId && payload.latestNotifId > latestNotifIdRef.current) {
            latestNotifIdRef.current = payload.latestNotifId;
          }
          if (Array.isArray(payload.items) && payload.items.length > 0) {
            handleIncomingItems(payload.items, true);
          }
        } catch {
          // Ignore malformed event data.
        }
      });

      es.addEventListener("notif_updated", (e) => {
        try {
          const payload = JSON.parse((e as MessageEvent).data) as { orderId?: number; status?: string };
          if (payload.orderId && payload.status) {
            setToasts((prev) =>
              prev.map((t) =>
                t.orderId === payload.orderId
                  ? { ...t, whatsapp: { ...t.whatsapp, status: payload.status! } }
                  : t,
              ),
            );
            setRecent((prev) =>
              prev.map((t) =>
                t.orderId === payload.orderId
                  ? { ...t, whatsapp: { ...t.whatsapp, status: payload.status! } }
                  : t,
              ),
            );
          }
        } catch {
          // Ignore malformed update.
        }
        router.refresh();
      });

      es.onerror = () => {
        setLiveState("reconnecting");
        es?.close();
        es = null;
        if (!closed && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 4000);
        }
      };
    };

    connect();

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void (async () => {
          const since = latestNotifIdRef.current;
          try {
            const res = await fetch(since > 0 ? `/api/admin/notifications?sinceId=${since}&limit=10` : "/api/admin/notifications?limit=8", {
              cache: "no-store",
            });
            if (!res.ok) return;
            const data = (await res.json()) as { notifications?: LiveFeedItem[] };
            if (since > 0 && Array.isArray(data.notifications) && data.notifications.length > 0) {
              handleIncomingItems([...data.notifications].reverse(), false);
            }
          } catch {
            // Ignore.
          }
        })();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      closed = true;
      es?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadRecent, router]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  function toggleSound() {
    const next = !soundOn;
    try {
      window.localStorage.setItem("ww_order_sound", next ? "on" : "off");
      window.dispatchEvent(new Event("ww-sound-change"));
    } catch {
      // Ignore.
    }
    if (next) playOrderChime();
  }

  async function postNotificationAction(payload: Record<string, unknown>, orderId?: number) {
    if (orderId) setBusyOrder(orderId);
    try {
      await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      await loadRecent();
      router.refresh();
    } finally {
      if (orderId) setBusyOrder(null);
    }
  }

  const dismissToast = (orderId: number) => {
    setToasts((prev) => prev.filter((t) => t.orderId !== orderId));
  };

  return (
    <>
      <div ref={dropdownRef} className="relative">
        <button
          type="button"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) void loadRecent();
          }}
          aria-label="অর্ডার বিজ্ঞপ্তি"
          className="relative flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-sky-50 hover:text-sky-900"
        >
          <span
            title={liveState === "live" ? "লাইভ সংযোগ চালু" : "পুনঃসংযোগ হচ্ছে…"}
            className={`inline-block h-2 w-2 rounded-full ${liveState === "live" ? "bg-emerald-500" : "bg-amber-400 animate-pulse"}`}
          />
          <span aria-hidden>🔔</span>
          <span className="hidden sm:inline">বিজ্ঞপ্তি</span>
          {displayUnread > 0 && (
            <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
              {bn(displayUnread)}
            </span>
          )}
        </button>

        {open && (
          <div className="fixed inset-x-3 top-14 z-50 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96">
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div>
                <p className="text-sm font-bold text-slate-900">সাম্প্রতিক অর্ডার বিজ্ঞপ্তি</p>
                <p className="text-[11px] text-slate-500">
                  {liveState === "live" ? "● লাইভ আপডেট চালু আছে" : "সংযোগ পরীক্ষা হচ্ছে…"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleSound}
                  title={soundOn ? "শব্দ বন্ধ করুন" : "শব্দ চালু করুন"}
                  className="rounded-lg px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                >
                  {soundOn ? "🔊" : "🔇"}
                </button>
                {displayUnread > 0 && (
                  <button
                    type="button"
                    onClick={() => void postNotificationAction({ action: "mark_all_read" })}
                    className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    সব পড়া হয়েছে
                  </button>
                )}
              </div>
            </div>

            {recent.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">এখনও কোনো অর্ডার বিজ্ঞপ্তি নেই।</p>
            ) : (
              <ul className="max-h-80 space-y-2 overflow-y-auto pr-0.5">
                {recent.map((item) => (
                  <li
                    key={item.notifId}
                    className={`rounded-xl border p-2.5 text-xs ${
                      item.notifStatus === "unread" ? "border-sky-200 bg-sky-50/50" : "border-slate-100 bg-slate-50/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/admin/customers/${item.customerId}`}
                          onClick={() => setOpen(false)}
                          className="font-bold text-sky-900 underline"
                        >
                          #{bn(item.orderId)} • {item.institutionName || item.customerName}
                        </Link>
                        <p className="text-slate-600">
                          {bn(item.jars)}টি জার • {taka(item.total)} • {fmtDate(item.deliveryDate)} ({labelOf(SLOTS, item.slot).split(" ")[0]})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.areaName ? `${item.areaName} • ` : ""}
                          {bn(item.customerPhone)}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] text-slate-400">{fmtDateTime(item.createdAt)}</span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          toneOf(NOTIFICATION_STATUS, item.whatsapp.status) === "green"
                            ? "bg-emerald-100 text-emerald-800"
                            : toneOf(NOTIFICATION_STATUS, item.whatsapp.status) === "red"
                              ? "bg-red-100 text-red-700"
                              : "bg-sky-100 text-sky-800"
                        }`}
                      >
                        WhatsApp: {labelOf(NOTIFICATION_STATUS, item.whatsapp.status)}
                      </span>
                      <div className="flex items-center gap-1">
                        {item.orderStatus === "new" && (
                          <button
                            type="button"
                            disabled={busyOrder === item.orderId}
                            onClick={() => void postNotificationAction({ action: "confirm_order", orderId: item.orderId }, item.orderId)}
                            className="rounded-lg bg-sky-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-sky-700"
                          >
                            নিশ্চিত
                          </button>
                        )}
                        {item.whatsapp.status !== "sent" && (
                          <button
                            type="button"
                            disabled={busyOrder === item.orderId}
                            onClick={() => void postNotificationAction({ action: "retry_whatsapp", orderId: item.orderId }, item.orderId)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            পুনরায় WA
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
              <Link href="/admin/notifications" onClick={() => setOpen(false)} className="font-semibold text-sky-700 underline">
                সব অর্ডার বিজ্ঞপ্তি দেখুন →
              </Link>
              <Link href="/admin/settings" onClick={() => setOpen(false)} className="text-slate-500 underline">
                WhatsApp সেটিংস
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Live Floating Order Notification Toasts */}
      {toasts.length > 0 && (
        <div className="fixed right-3 bottom-20 left-3 z-50 space-y-2 sm:left-auto sm:w-96 lg:bottom-4" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.orderId} className="rounded-2xl border border-sky-300 bg-white p-3.5 shadow-xl ring-2 ring-sky-100">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-sky-700 uppercase">🔔 নতুন অর্ডার এসেছে! #{bn(t.orderId)}</p>
                  <p className="text-sm font-bold text-slate-900">{t.institutionName || t.customerName}</p>
                  <p className="text-xs text-slate-600">
                    📞 <a href={`tel:${t.customerPhone}`} className="font-semibold text-sky-700 underline">{bn(t.customerPhone)}</a> •{" "}
                    {bn(t.jars)}টি জার • <b>{taka(t.total)}</b>
                  </p>
                  <p className="text-xs text-slate-500">
                    📅 {fmtDate(t.deliveryDate)} ({labelOf(SLOTS, t.slot).split(" ")[0]})
                    {t.areaName ? ` • ${t.areaName}` : ""}
                  </p>
                  {t.address && <p className="mt-0.5 text-[11px] text-slate-500">🏠 {t.address}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.orderId)}
                  aria-label="বন্ধ করুন"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  ✕
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                <span className="text-[11px] font-semibold text-slate-600">
                  WhatsApp: {labelOf(NOTIFICATION_STATUS, t.whatsapp.status)}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={busyOrder === t.orderId}
                    onClick={async () => {
                      await postNotificationAction({ action: "confirm_order", orderId: t.orderId }, t.orderId);
                      dismissToast(t.orderId);
                    }}
                    className="btn btn-primary btn-sm !py-1 text-xs"
                  >
                    ✔ নিশ্চিত করুন
                  </button>
                  <Link href="/admin/notifications" onClick={() => dismissToast(t.orderId)} className="btn btn-ghost btn-sm !py-1 text-xs">
                    বিস্তারিত
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
