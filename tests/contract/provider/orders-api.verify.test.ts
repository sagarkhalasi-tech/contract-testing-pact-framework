import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Verifier } from '@pact-foundation/pact';
import { createOrdersApp } from '../../../src/orders-api/app';
import { createOrderShippedEvent } from '../../../src/orders-api/events';
import { Order, OrderRepository } from '../../../src/orders-api/repository';
import { HAPPY_TOKEN, ISO_EXAMPLE, ORDER_ID } from '../helpers/fixtures';
import { ORDERS_API } from '../helpers/pact';
import { pactSourceOptions, PROVIDER_VALID_TOKEN } from '../helpers/verifier-options';

function sampleOrder(id: string, status: Order['status']): Order {
  return {
    id,
    userId: 7,
    status,
    items: [{ productId: 1, quantity: 2, unitPrice: 89.99 }],
    total: 179.98,
    createdAt: ISO_EXAMPLE,
  };
}

describe('orders-api provider verification', () => {
  const repository = new OrderRepository();
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = createOrdersApp({ repository, validToken: PROVIDER_VALID_TOKEN });
    server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it('satisfies every pact of its consumers (HTTP and messages)', async () => {
    await new Verifier({
      provider: ORDERS_API,
      providerBaseUrl: baseUrl,
      logLevel: 'warn',
      beforeEach: async () => repository.clear(),

      // The consumer used an example token. Swap it for a real one, but leave the
      // "expired token" interaction alone so it still gets its 401.
      requestFilter: (req, _res, next) => {
        if (req.headers.authorization === `Bearer ${HAPPY_TOKEN}`) {
          req.headers.authorization = `Bearer ${PROVIDER_VALID_TOKEN}`;
        }
        next();
      },

      stateHandlers: {
        'order 5c1d3e5a exists': async (params) => {
          const orderId = (params as { orderId?: string } | undefined)?.orderId ?? ORDER_ID;
          repository.save(sampleOrder(orderId, 'PENDING'));
        },
        'order 00000000 does not exist': async () => {
          repository.clear();
        },
        'orders can be created': async () => {
          repository.clear();
        },
        'order 5c1d3e5a was shipped': async (params) => {
          const orderId = (params as { orderId?: string } | undefined)?.orderId ?? ORDER_ID;
          repository.save(sampleOrder(orderId, 'SHIPPED'));
        },
      },

      // Message contracts: the provider returns the message the consumer expects.
      messageProviders: {
        'an order shipped event': async () => {
          const order = repository.findById(ORDER_ID);
          if (!order) throw new Error('state handler did not create the order');
          return createOrderShippedEvent(order, { trackingNumber: 'TRK123456', carrier: 'DHL' });
        },
      },
      ...pactSourceOptions(ORDERS_API),
    }).verifyProvider();
  });
});
