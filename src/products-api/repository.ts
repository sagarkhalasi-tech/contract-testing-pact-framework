export interface Product {
  id: number;
  name: string;
  category: string;
  price: number;
  currency: string;
  inStock: boolean;
}

export const SEED_PRODUCTS: Product[] = [
  {
    id: 1,
    name: 'Mechanical Keyboard',
    category: 'accessories',
    price: 89.99,
    currency: 'USD',
    inStock: true,
  },
  {
    id: 2,
    name: 'Noise Cancelling Headphones',
    category: 'audio',
    price: 199.5,
    currency: 'USD',
    inStock: true,
  },
  {
    id: 3,
    name: 'USB-C Dock',
    category: 'accessories',
    price: 129,
    currency: 'USD',
    inStock: false,
  },
];

/** Very small in-memory store. Contract tests reset it from provider state handlers. */
export class ProductRepository {
  private products = new Map<number, Product>();

  constructor(seed: Product[] = SEED_PRODUCTS) {
    this.reset(seed);
  }

  reset(seed: Product[] = SEED_PRODUCTS): void {
    this.products = new Map(seed.map((p) => [p.id, { ...p }]));
  }

  findById(id: number): Product | undefined {
    return this.products.get(id);
  }

  list(category?: string): Product[] {
    const all = [...this.products.values()];
    return category ? all.filter((p) => p.category === category) : all;
  }

  upsert(product: Product): void {
    this.products.set(product.id, { ...product });
  }

  remove(id: number): void {
    this.products.delete(id);
  }

  clear(): void {
    this.products.clear();
  }
}
