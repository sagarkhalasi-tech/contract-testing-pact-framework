import { randomUUID } from 'node:crypto';
import express, { Express, NextFunction, Request, Response } from 'express';
import { Order, OrderItem, OrderRepository } from './repository';

export interface OrdersAppOptions {
  repository?: OrderRepository;
  /** Bearer token that the API accepts. */
  validToken?: string;
}

interface CreateOrderBody {
  userId?: unknown;
  items?: unknown;
}

export function validateCreateOrder(body: CreateOrderBody): {
  error?: string;
  items?: OrderItem[];
} {
  if (typeof body.userId !== 'number' || !Number.isInteger(body.userId)) {
    return { error: 'userId must be an integer' };
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return { error: 'items must not be empty' };
  }
  const items: OrderItem[] = [];
  for (const raw of body.items as Record<string, unknown>[]) {
    const { productId, quantity, unitPrice } = raw ?? {};
    if (
      typeof productId !== 'number' ||
      typeof quantity !== 'number' ||
      typeof unitPrice !== 'number' ||
      quantity < 1
    ) {
      return { error: 'each item needs productId, quantity (>= 1) and unitPrice' };
    }
    items.push({ productId, quantity, unitPrice });
  }
  return { items };
}

export function calculateTotal(items: OrderItem[]): number {
  const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  return Math.round(total * 100) / 100;
}

export function createOrdersApp(options: OrdersAppOptions = {}): Express {
  const repository = options.repository ?? new OrderRepository();
  const validToken = options.validToken ?? 'valid-token';
  const app = express();
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'UP', service: 'orders-api' });
  });

  const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
    if (req.header('Authorization') !== `Bearer ${validToken}`) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    next();
  };

  app.get('/orders/:id', requireAuth, (req, res) => {
    const order = repository.findById(String(req.params.id));
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    res.json(order);
  });

  app.post('/orders', requireAuth, (req, res) => {
    const { error, items } = validateCreateOrder(req.body ?? {});
    if (error || !items) {
      res.status(400).json({ error });
      return;
    }
    const order: Order = {
      id: randomUUID(),
      userId: req.body.userId,
      status: 'PENDING',
      items,
      total: calculateTotal(items),
      createdAt: new Date().toISOString(),
    };
    repository.save(order);
    res.status(201).location(`/orders/${order.id}`).json(order);
  });

  return app;
}
