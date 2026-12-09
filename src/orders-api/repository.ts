export type OrderStatus = 'PENDING' | 'PAID' | 'SHIPPED';

export interface OrderItem {
  productId: number;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  userId: number;
  status: OrderStatus;
  items: OrderItem[];
  total: number;
  createdAt: string;
}

export class OrderRepository {
  private orders = new Map<string, Order>();

  save(order: Order): Order {
    this.orders.set(order.id, { ...order });
    return order;
  }

  findById(id: string): Order | undefined {
    return this.orders.get(id);
  }

  clear(): void {
    this.orders.clear();
  }
}
