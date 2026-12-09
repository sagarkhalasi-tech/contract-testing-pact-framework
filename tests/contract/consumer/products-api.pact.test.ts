import { MatchersV3 } from '@pact-foundation/pact';
import { ProductsClient } from '../../../src/bff/clients/products-client';
import { NotFoundError } from '../../../src/bff/errors';
import { createPact, PRODUCTS_API } from '../helpers/pact';

const { like, eachLike, integer, decimal, boolean, regex, string } = MatchersV3;

/**
 * The BFF only reads id, name, price, currency and inStock.
 * The contract lists exactly these fields, so the provider is free to add others.
 */
const productShape = {
  id: integer(1),
  name: string('Mechanical Keyboard'),
  price: decimal(89.99),
  currency: regex(/^[A-Z]{3}$/, 'USD'),
  inStock: boolean(true),
};

describe('web-bff -> products-api contract', () => {
  const pact = createPact(PRODUCTS_API);

  it('gets one product', async () => {
    await pact
      .addInteraction()
      .given('product 1 exists')
      .uponReceiving('a request for product 1')
      .withRequest('GET', '/products/1', (b) => b.headers({ Accept: 'application/json' }))
      .willRespondWith(200, (b) =>
        b
          .headers({
            'Content-Type': regex(/^application\/json(;.*)?$/, 'application/json; charset=utf-8'),
          })
          .jsonBody(like(productShape)),
      )
      .executeTest(async (mock) => {
        const product = await new ProductsClient(mock.url).getProduct(1);
        expect(product.id).toBe(1);
        expect(typeof product.price).toBe('number');
      });
  });

  it('gets 404 when the product does not exist', async () => {
    await pact
      .addInteraction()
      .given('product 999 does not exist')
      .uponReceiving('a request for a missing product')
      .withRequest('GET', '/products/999', (b) => b.headers({ Accept: 'application/json' }))
      .willRespondWith(404, (b) => b.jsonBody({ error: 'Product not found' }))
      .executeTest(async (mock) => {
        await expect(new ProductsClient(mock.url).getProduct(999)).rejects.toThrow(NotFoundError);
      });
  });

  it('lists products of one category', async () => {
    await pact
      .addInteraction()
      .given('products exist in category audio')
      .uponReceiving('a request for audio products')
      .withRequest('GET', '/products', (b) =>
        b.query({ category: 'audio' }).headers({ Accept: 'application/json' }),
      )
      .willRespondWith(200, (b) => b.jsonBody(eachLike(productShape)))
      .executeTest(async (mock) => {
        const products = await new ProductsClient(mock.url).listProducts('audio');
        expect(products.length).toBeGreaterThan(0);
      });
  });
});
