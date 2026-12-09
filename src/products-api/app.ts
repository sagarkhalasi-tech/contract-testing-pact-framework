import express, { Express } from 'express';
import { Product, ProductRepository } from './repository';

export interface ProductsAppOptions {
  repository?: ProductRepository;
  /**
   * Demo switch for the documented breaking-change scenario.
   * When true, the API renames `price` to `priceInCents` (a breaking change for consumers).
   */
  breakingChange?: boolean;
}

function toDto(product: Product, breakingChange: boolean): Record<string, unknown> {
  if (!breakingChange) return { ...product };
  const { price, ...rest } = product;
  return { ...rest, priceInCents: Math.round(price * 100) };
}

export function createProductsApp(options: ProductsAppOptions = {}): Express {
  const repository = options.repository ?? new ProductRepository();
  const breaking = options.breakingChange ?? false;
  const app = express();
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'UP', service: 'products-api' });
  });

  app.get('/products', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    res.json(repository.list(category).map((p) => toDto(p, breaking)));
  });

  app.get('/products/:id', (req, res) => {
    const id = Number(req.params.id);
    const product = Number.isInteger(id) ? repository.findById(id) : undefined;
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    res.json(toDto(product, breaking));
  });

  return app;
}
