import cors from 'cors';
import express, { ErrorRequestHandler, Express } from 'express';
import { NotificationStore } from './events/order-shipped-handler';
import { NotFoundError, UpstreamError, ValidationError } from './errors';
import { ShopService } from './service';

export interface BffOptions {
  service: ShopService;
  notifications?: NotificationStore;
}

export function createBffApp({
  service,
  notifications = new NotificationStore(),
}: BffOptions): Express {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'UP', service: 'web-bff' });
  });

  app.get('/api/products', async (req, res, next) => {
    try {
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      res.json(await service.listProducts(category));
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/products/:id', async (req, res, next) => {
    try {
      res.json(await service.getProduct(Number(req.params.id)));
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/orders/:id', async (req, res, next) => {
    try {
      res.json(await service.getOrderDetails(String(req.params.id)));
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/orders', async (req, res, next) => {
    try {
      res.status(201).json(await service.placeOrder(req.body));
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/users/:id/notifications', (req, res) => {
    res.json(notifications.forUser(Number(req.params.id)));
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof NotFoundError) {
      res.status(404).json({ error: err.message });
    } else if (err instanceof ValidationError) {
      res.status(400).json({ error: err.message });
    } else if (err instanceof UpstreamError) {
      res.status(502).json({ error: err.message });
    } else {
      res.status(500).json({ error: 'Internal error' });
    }
  };
  app.use(onError);

  return app;
}
