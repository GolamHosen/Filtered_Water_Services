export type OrderRealtimeEvent =
  | { type: "new_order"; notifId: number; orderId: number; at: string }
  | { type: "notif_updated"; orderId: number; channel: string; status: string; at: string };

type Listener = (event: OrderRealtimeEvent) => void;

const g = globalThis as typeof globalThis & {
  __wwOrderEventListeners?: Set<Listener>;
};

function listeners(): Set<Listener> {
  if (!g.__wwOrderEventListeners) {
    g.__wwOrderEventListeners = new Set<Listener>();
  }
  return g.__wwOrderEventListeners;
}

/** Subscribe to real-time in-process order notification events. */
export function subscribeOrderEvents(listener: Listener): () => void {
  const set = listeners();
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

/** Broadcast an order or notification status update to all open admin streams. */
export function emitOrderEvent(event: OrderRealtimeEvent): void {
  for (const fn of listeners()) {
    try {
      fn(event);
    } catch {
      // Ignore failing stream subscribers; abort handler removes them.
    }
  }
}
