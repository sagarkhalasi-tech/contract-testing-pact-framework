import { NotFoundError, UpstreamError, ValidationError } from '../errors';

export interface OrderItemView {
  productId: number;
  quantity: number;
  unitPrice: number;
}

export interface OrderView {
  id: string;
  userId: number;
  status: string;
  items: OrderItemView[];
  total: number;
  createdAt: string;
}

export interface NewOrder {
  userId: number;
  items: OrderItemView[];
}

export class OrdersClient {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  private headers(): Record<string, string> {
    return {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.token}`,
    };
  }

  async getOrder(id: string): Promise<OrderView> {
    const res = await fetch(`${this.baseUrl}/orders/${id}`, { headers: this.headers() });
    if (res.status === 404) throw new NotFoundError(`Order ${id} not found`);
    if (!res.ok) throw new UpstreamError('orders-api failed', res.status);
    return (await res.json()) as OrderView;
  }

  async createOrder(order: NewOrder): Promise<OrderView> {
    const res = await fetch(`${this.baseUrl}/orders`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(order),
    });
    if (res.status === 400) {
      const body = (await res.json()) as { error?: string };
      throw new ValidationError(body.error ?? 'Invalid order');
    }
    if (!res.ok) throw new UpstreamError('orders-api failed', res.status);
    return (await res.json()) as OrderView;
  }
}
