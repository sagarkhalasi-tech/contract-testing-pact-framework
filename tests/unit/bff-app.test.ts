import request from 'supertest';
import { createBffApp } from '../../src/bff/app';
import { NotFoundError, UpstreamError, ValidationError } from '../../src/bff/errors';
import { NotificationStore, handleOrderShipped } from '../../src/bff/events/order-shipped-handler';
import { ShopService } from '../../src/bff/service';

function appWith(
  service: Partial<Record<keyof ShopService, jest.Mock>>,
  notifications?: NotificationStore,
) {
  return createBffApp({ service: service as unknown as ShopService, notifications });
}

describe('web-bff routes', () => {
  it('returns products', async () => {
    const app = appWith({ listProducts: jest.fn().mockResolvedValue([{ id: 1 }]) });
    const res = await request(app).get('/api/products?category=audio');
    expect(res.body).toEqual([{ id: 1 }]);
  });

  it('maps NotFoundError to 404', async () => {
    const app = appWith({ getProduct: jest.fn().mockRejectedValue(new NotFoundError('missing')) });
    const res = await request(app).get('/api/products/5');
    expect(res.status).toBe(404);
  });

  it('maps ValidationError to 400', async () => {
    const app = appWith({ placeOrder: jest.fn().mockRejectedValue(new ValidationError('bad')) });
    const res = await request(app).post('/api/orders').send({});
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'bad' });
  });

  it('maps UpstreamError to 502', async () => {
    const app = appWith({
      getOrderDetails: jest.fn().mockRejectedValue(new UpstreamError('down', 500)),
    });
    const res = await request(app).get('/api/orders/x');
    expect(res.status).toBe(502);
  });

  it('maps unknown errors to 500', async () => {
    const app = appWith({ getOrderDetails: jest.fn().mockRejectedValue(new Error('boom')) });
    const res = await request(app).get('/api/orders/x');
    expect(res.status).toBe(500);
  });

  it('returns 201 when an order is placed', async () => {
    const app = appWith({ placeOrder: jest.fn().mockResolvedValue({ id: 'o1' }) });
    const res = await request(app).post('/api/orders').send({ userId: 1, items: [] });
    expect(res.status).toBe(201);
  });

  it('exposes notifications created from events', async () => {
    const notifications = new NotificationStore();
    handleOrderShipped(
      {
        eventType: 'order.shipped',
        orderId: 'o1',
        userId: 7,
        trackingNumber: 'T1',
        carrier: 'DHL',
        shippedAt: 'now',
      },
      notifications,
    );
    const res = await request(appWith({}, notifications)).get('/api/users/7/notifications');
    expect(res.body).toHaveLength(1);
    expect(res.body[0].message).toContain('T1');
  });
});

describe('order shipped handler', () => {
  it('rejects other event types', () => {
    expect(() =>
      handleOrderShipped(
        {
          eventType: 'order.cancelled',
          orderId: 'o',
          userId: 1,
          trackingNumber: 't',
          carrier: 'c',
          shippedAt: 'n',
        },
        new NotificationStore(),
      ),
    ).toThrow(/Unsupported/);
  });

  it('can clear the store', () => {
    const store = new NotificationStore();
    store.add({ userId: 1, orderId: 'o', message: 'm', createdAt: 'n' });
    store.clear();
    expect(store.forUser(1)).toHaveLength(0);
  });
});
