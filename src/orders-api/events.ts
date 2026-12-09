import { Order } from './repository';

/** Event published by the Orders API when an order leaves the warehouse. */
export interface OrderShippedEvent {
  eventType: 'order.shipped';
  orderId: string;
  userId: number;
  trackingNumber: string;
  carrier: string;
  shippedAt: string;
}

export function createOrderShippedEvent(
  order: Order,
  shipment: { trackingNumber: string; carrier: string; shippedAt?: string },
): OrderShippedEvent {
  return {
    eventType: 'order.shipped',
    orderId: order.id,
    userId: order.userId,
    trackingNumber: shipment.trackingNumber,
    carrier: shipment.carrier,
    shippedAt: shipment.shippedAt ?? new Date().toISOString(),
  };
}
