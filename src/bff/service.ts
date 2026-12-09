import { NewOrder, OrdersClient, OrderView } from './clients/orders-client';
import { ProductsClient, ProductSummary } from './clients/products-client';
import { ValidationError } from './errors';

export interface OrderDetails extends OrderView {
  lines: { productId: number; name: string; quantity: number; lineTotal: number }[];
}

export interface OrderRequest {
  userId: number;
  items: { productId: number; quantity: number }[];
}

type ProductsPort = Pick<ProductsClient, 'getProduct' | 'listProducts'>;
type OrdersPort = Pick<OrdersClient, 'getOrder' | 'createOrder'>;

/** Aggregates data from both providers. This is the logic the unit tests cover. */
export class ShopService {
  constructor(
    private readonly products: ProductsPort,
    private readonly orders: OrdersPort,
  ) {}

  listProducts(category?: string): Promise<ProductSummary[]> {
    return this.products.listProducts(category);
  }

  getProduct(id: number): Promise<ProductSummary> {
    return this.products.getProduct(id);
  }

  async getOrderDetails(orderId: string): Promise<OrderDetails> {
    const order = await this.orders.getOrder(orderId);
    const lines = await Promise.all(
      order.items.map(async (item) => {
        const product = await this.products.getProduct(item.productId);
        return {
          productId: item.productId,
          name: product.name,
          quantity: item.quantity,
          lineTotal: Math.round(item.unitPrice * item.quantity * 100) / 100,
        };
      }),
    );
    return { ...order, lines };
  }

  async placeOrder(request: OrderRequest): Promise<OrderView> {
    if (!request.items || request.items.length === 0) {
      throw new ValidationError('items must not be empty');
    }
    const items: NewOrder['items'] = [];
    for (const line of request.items) {
      const product = await this.products.getProduct(line.productId);
      if (!product.inStock) {
        throw new ValidationError(`Product ${product.name} is out of stock`);
      }
      items.push({ productId: product.id, quantity: line.quantity, unitPrice: product.price });
    }
    return this.orders.createOrder({ userId: request.userId, items });
  }
}
