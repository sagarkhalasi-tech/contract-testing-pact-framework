import { NotFoundError, UpstreamError } from '../errors';

/** Only the fields the BFF really uses. The contract describes exactly this. */
export interface ProductSummary {
  id: number;
  name: string;
  price: number;
  currency: string;
  inStock: boolean;
}

export class ProductsClient {
  constructor(private readonly baseUrl: string) {}

  async getProduct(id: number): Promise<ProductSummary> {
    const res = await fetch(`${this.baseUrl}/products/${id}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) throw new NotFoundError(`Product ${id} not found`);
    if (!res.ok) throw new UpstreamError('products-api failed', res.status);
    return (await res.json()) as ProductSummary;
  }

  async listProducts(category?: string): Promise<ProductSummary[]> {
    const query = category ? `?category=${encodeURIComponent(category)}` : '';
    const res = await fetch(`${this.baseUrl}/products${query}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new UpstreamError('products-api failed', res.status);
    return (await res.json()) as ProductSummary[];
  }
}
