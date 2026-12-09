import request from 'supertest';
import { createOrdersApp } from '../../src/orders-api/app';
import { OrderRepository } from '../../src/orders-api/repository';
import { createProductsApp } from '../../src/products-api/app';
import { findOperation, jsonSchemaOf, loadSpec, Spec, validateAgainst } from './helpers/openapi';

/** Schema check of the REAL provider responses. This is the "provider side" of the OpenAPI check. */
function expectMatchesSpec(
  spec: Spec,
  method: string,
  urlPath: string,
  status: number,
  body: unknown,
) {
  const found = findOperation(spec, method, urlPath);
  expect(found).toBeDefined();
  const response = found?.operation.responses[String(status)];
  expect(response).toBeDefined();
  const schema = jsonSchemaOf(response?.content);
  expect(schema).toBeDefined();
  expect(validateAgainst(schema as object, body)).toEqual([]);
}

describe('products-api responses follow products-api.yaml', () => {
  const app = createProductsApp();
  let spec: Spec;
  beforeAll(async () => {
    spec = await loadSpec('products-api.yaml');
  });

  it('GET /products', async () => {
    const res = await request(app).get('/products');
    expectMatchesSpec(spec, 'get', '/products', res.status, res.body);
  });

  it('GET /products/1', async () => {
    const res = await request(app).get('/products/1');
    expectMatchesSpec(spec, 'get', '/products/1', res.status, res.body);
  });

  it('GET /products/999 (404)', async () => {
    const res = await request(app).get('/products/999');
    expectMatchesSpec(spec, 'get', '/products/999', res.status, res.body);
  });

  it('catches the breaking change: price renamed to priceInCents', async () => {
    const res = await request(createProductsApp({ breakingChange: true })).get('/products/1');
    const schema = jsonSchemaOf(
      findOperation(spec, 'get', '/products/1')?.operation.responses['200'].content,
    );
    expect(validateAgainst(schema as object, res.body).join()).toContain(
      "must have required property 'price'",
    );
  });
});

describe('orders-api responses follow orders-api.yaml', () => {
  const repository = new OrderRepository();
  const app = createOrdersApp({ repository });
  const auth = { Authorization: 'Bearer valid-token' };
  let spec: Spec;
  beforeAll(async () => {
    spec = await loadSpec('orders-api.yaml');
  });

  it('POST /orders (201) and GET /orders/:id (200)', async () => {
    const created = await request(app)
      .post('/orders')
      .set(auth)
      .send({ userId: 7, items: [{ productId: 1, quantity: 2, unitPrice: 89.99 }] });
    expectMatchesSpec(spec, 'post', '/orders', created.status, created.body);

    const read = await request(app).get(`/orders/${created.body.id}`).set(auth);
    expectMatchesSpec(spec, 'get', `/orders/${created.body.id}`, read.status, read.body);
  });

  it('POST /orders (400)', async () => {
    const res = await request(app).post('/orders').set(auth).send({ userId: 7, items: [] });
    expectMatchesSpec(spec, 'post', '/orders', res.status, res.body);
  });

  it('GET /orders/:id (404 and 401)', async () => {
    const id = '00000000-0000-4000-8000-000000000000';
    const notFound = await request(app).get(`/orders/${id}`).set(auth);
    expectMatchesSpec(spec, 'get', `/orders/${id}`, notFound.status, notFound.body);
    const unauthorized = await request(app).get(`/orders/${id}`);
    expectMatchesSpec(spec, 'get', `/orders/${id}`, unauthorized.status, unauthorized.body);
  });
});
