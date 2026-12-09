import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Verifier } from '@pact-foundation/pact';
import { createProductsApp } from '../../../src/products-api/app';
import { ProductRepository } from '../../../src/products-api/repository';
import { PRODUCTS_API } from '../helpers/pact';
import { pactSourceOptions } from '../helpers/verifier-options';

describe('products-api provider verification', () => {
  const repository = new ProductRepository();
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = createProductsApp({
      repository,
      breakingChange: process.env.BREAKING_CHANGE === 'true',
    });
    server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it('satisfies every pact of its consumers', async () => {
    await new Verifier({
      provider: PRODUCTS_API,
      providerBaseUrl: baseUrl,
      logLevel: 'warn',
      // Every interaction starts from the default data set. State handlers then adjust it.
      beforeEach: async () => repository.reset(),
      stateHandlers: {
        'product 1 exists': async () => {
          repository.upsert({
            id: 1,
            name: 'Mechanical Keyboard',
            category: 'accessories',
            price: 89.99,
            currency: 'USD',
            inStock: true,
          });
        },
        'product 999 does not exist': async () => {
          repository.remove(999);
        },
        'products exist in category audio': async () => {
          repository.upsert({
            id: 2,
            name: 'Noise Cancelling Headphones',
            category: 'audio',
            price: 199.5,
            currency: 'USD',
            inStock: true,
          });
        },
      },
      ...pactSourceOptions(PRODUCTS_API),
    }).verifyProvider();
  });
});
