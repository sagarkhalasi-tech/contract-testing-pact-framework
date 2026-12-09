export interface Notification {
  userId: number;
  orderId: string;
  message: string;
  createdAt: string;
}

export class NotificationStore {
  private items: Notification[] = [];

  add(n: Notification): void {
    this.items.push(n);
  }

  forUser(userId: number): Notification[] {
    return this.items.filter((n) => n.userId === userId);
  }

  clear(): void {
    this.items = [];
  }
}

/** The part of the `order.shipped` event the BFF depends on. */
export interface OrderShippedMessage {
  eventType: string;
  orderId: string;
  userId: number;
  trackingNumber: string;
  carrier: string;
  shippedAt: string;
}

export function handleOrderShipped(message: OrderShippedMessage, store: NotificationStore): void {
  if (message.eventType !== 'order.shipped') {
    throw new Error(`Unsupported event type: ${message.eventType}`);
  }
  store.add({
    userId: message.userId,
    orderId: message.orderId,
    message: `Your order ${message.orderId} was shipped with ${message.carrier}. Tracking: ${message.trackingNumber}`,
    createdAt: message.shippedAt,
  });
}
