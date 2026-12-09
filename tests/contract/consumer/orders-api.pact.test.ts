import { MatchersV3 } from '@pact-foundation/pact';
import { OrdersClient } from '../../../src/bff/clients/orders-client';
import { NotFoundError, UpstreamError, ValidationError } from '../../../src/bff/errors';
import {
  EXPIRED_TOKEN,
  HAPPY_TOKEN,
  ISO_EXAMPLE,
  ISO_MILLIS_FORMAT,
  ORDER_ID,
  UNKNOWN_ORDER_ID,
} from '../helpers/fixtures';
import { createPact, ORDERS_API } from '../helpers/pact';

const { like, eachLike, integer, decimal, regex, datetime } = MatchersV3;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const orderShape = {
  id: regex(UUID, ORDER_ID),
  userId: integer(7),
  status: regex(/^(PENDING|PAID|SHIPPED)$/, 'PENDING'),
  items: eachLike({ productId: integer(1), quantity: integer(2), unitPrice: decimal(89.99) }),
  total: decimal(179.98),
  createdAt: datetime(ISO_MILLIS_FORMAT, ISO_EXAMPLE),
};

const bearer = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/json',
});

describe('web-bff -> orders-api contract (HTTP)', () => {
  const pact = createPact(ORDERS_API);

  it('gets an order by id', async () => {
    await pact
      .addInteraction()
      .given('order 5c1d3e5a exists', { orderId: ORDER_ID })
      .uponReceiving('a request for an existing order')
      .withRequest('GET', `/orders/${ORDER_ID}`, (b) =>
        // Any "Bearer <something>" token is accepted by the matcher. The provider test swaps in a valid one.
        b.headers({
          Accept: 'application/json',
          Authorization: regex(/^Bearer .+$/, `Bearer ${HAPPY_TOKEN}`),
        }),
      )
      .willRespondWith(200, (b) => b.jsonBody(like(orderShape)))
      .executeTest(async (mock) => {
        const order = await new OrdersClient(mock.url, HAPPY_TOKEN).getOrder(ORDER_ID);
        expect(order.id).toBe(ORDER_ID);
        expect(order.items.length).toBeGreaterThan(0);
      });
  });

  it('gets 404 for an unknown order', async () => {
    await pact
      .addInteraction()
      .given('order 00000000 does not exist')
      .uponReceiving('a request for a missing order')
      .withRequest('GET', `/orders/${UNKNOWN_ORDER_ID}`, (b) => b.headers(bearer(HAPPY_TOKEN)))
      .willRespondWith(404, (b) => b.jsonBody({ error: 'Order not found' }))
      .executeTest(async (mock) => {
        await expect(
          new OrdersClient(mock.url, HAPPY_TOKEN).getOrder(UNKNOWN_ORDER_ID),
        ).rejects.toThrow(NotFoundError);
      });
  });

  it('gets 401 when the token is expired', async () => {
    await pact
      .addInteraction()
      .uponReceiving('a request with an expired token')
      .withRequest('GET', `/orders/${ORDER_ID}`, (b) => b.headers(bearer(EXPIRED_TOKEN)))
      .willRespondWith(401, (b) => b.jsonBody({ error: 'Unauthorized' }))
      .executeTest(async (mock) => {
        const err = await new OrdersClient(mock.url, EXPIRED_TOKEN)
          .getOrder(ORDER_ID)
          .catch((e) => e);
        expect(err).toBeInstanceOf(UpstreamError);
        expect((err as UpstreamError).status).toBe(401);
      });
  });

  it('creates an order', async () => {
    await pact
      .addInteraction()
      .given('orders can be created')
      .uponReceiving('a request to create an order')
      .withRequest('POST', '/orders', (b) =>
        b
          .headers({ ...bearer(HAPPY_TOKEN), 'Content-Type': 'application/json' })
          .jsonBody({
            userId: integer(7),
            items: eachLike({
              productId: integer(1),
              quantity: integer(2),
              unitPrice: decimal(89.99),
            }),
          }),
      )
      .willRespondWith(201, (b) =>
        b
          .headers({ Location: regex(/^\/orders\/.+$/, `/orders/${ORDER_ID}`) })
          .jsonBody(like({ ...orderShape, status: 'PENDING' })),
      )
      .executeTest(async (mock) => {
        const order = await new OrdersClient(mock.url, HAPPY_TOKEN).createOrder({
          userId: 7,
          items: [{ productId: 1, quantity: 2, unitPrice: 89.99 }],
        });
        expect(order.status).toBe('PENDING');
      });
  });

  it('gets 400 when the order has no items', async () => {
    await pact
      .addInteraction()
      .given('orders can be created')
      .uponReceiving('a request to create an order without items')
      .withRequest('POST', '/orders', (b) =>
        b
          .headers({ ...bearer(HAPPY_TOKEN), 'Content-Type': 'application/json' })
          .jsonBody({ userId: 7, items: [] }),
      )
      .willRespondWith(400, (b) => b.jsonBody({ error: 'items must not be empty' }))
      .executeTest(async (mock) => {
        await expect(
          new OrdersClient(mock.url, HAPPY_TOKEN).createOrder({ userId: 7, items: [] }),
        ).rejects.toThrow(ValidationError);
      });
  });
});
