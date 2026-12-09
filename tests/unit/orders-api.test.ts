import request from 'supertest';
import { calculateTotal, createOrdersApp, validateCreateOrder } from '../../src/orders-api/app';
import { createOrderShippedEvent } from '../../src/orders-api/events';
import { OrderRepository } from '../../src/orders-api/repository';

const auth = { Authorization: 'Bearer valid-token' };
const newOrder = { userId: 7, items: [{ productId: 1, quantity: 2, unitPrice: 10.5 }] };

describe('orders-api', () => {
  const repository = new OrderRepository();
  const app = createOrdersApp({ repository });

  beforeEach(() => repository.clear());

  it('rejects requests without a token', async () => {
    const res = await request(app).get('/orders/abc');
    expect(res.status).toBe(401);
  });

  it('rejects requests with a wrong token', async () => {
    const res = await request(app).get('/orders/abc').set('Authorization', 'Bearer nope');
    expect(res.status).toBe(401);
  });

  it('creates an order and returns 201 with a Location header', async () => {
    const res = await request(app).post('/orders').set(auth).send(newOrder);
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/orders/${res.body.id}`);
    expect(res.body).toMatchObject({ userId: 7, status: 'PENDING', total: 21 });
  });

  it('reads back a created order', async () => {
    const created = await request(app).post('/orders').set(auth).send(newOrder);
    const res = await request(app).get(`/orders/${created.body.id}`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.body.id);
  });

  it('returns 404 for an unknown order', async () => {
    const res = await request(app).get('/orders/unknown').set(auth);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Order not found' });
  });

  it('returns 400 for an empty order', async () => {
    const res = await request(app).post('/orders').set(auth).send({ userId: 7, items: [] });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'items must not be empty' });
  });

  it('validates the body', () => {
    expect(validateCreateOrder({ userId: 'x', items: [] }).error).toMatch(/userId/);
    expect(
      validateCreateOrder({ userId: 1, items: [{ productId: 1, quantity: 0, unitPrice: 1 }] })
        .error,
    ).toMatch(/quantity/);
    expect(validateCreateOrder(newOrder).items).toHaveLength(1);
  });

  it('calculates totals with two decimals', () => {
    expect(calculateTotal([{ productId: 1, quantity: 3, unitPrice: 0.1 }])).toBe(0.3);
  });

  it('builds an order.shipped event', () => {
    const order = {
      id: 'o-1',
      userId: 7,
      status: 'SHIPPED' as const,
      items: [],
      total: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const event = createOrderShippedEvent(order, {
      trackingNumber: 'TRK1',
      carrier: 'DHL',
      shippedAt: '2026-01-02T00:00:00.000Z',
    });
    expect(event).toEqual({
      eventType: 'order.shipped',
      orderId: 'o-1',
      userId: 7,
      trackingNumber: 'TRK1',
      carrier: 'DHL',
      shippedAt: '2026-01-02T00:00:00.000Z',
    });
  });
});
