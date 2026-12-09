import request from 'supertest';
import { createProductsApp } from '../../src/products-api/app';
import { ProductRepository } from '../../src/products-api/repository';

describe('products-api', () => {
  const repository = new ProductRepository();
  const app = createProductsApp({ repository });

  beforeEach(() => repository.reset());

  it('returns a product by id', async () => {
    const res = await request(app).get('/products/1');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 1, name: 'Mechanical Keyboard', price: 89.99 });
  });

  it('returns 404 for an unknown product', async () => {
    const res = await request(app).get('/products/999');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Product not found' });
  });

  it('returns 404 for a non numeric id', async () => {
    const res = await request(app).get('/products/abc');
    expect(res.status).toBe(404);
  });

  it('lists all products', async () => {
    const res = await request(app).get('/products');
    expect(res.body).toHaveLength(3);
  });

  it('filters products by category', async () => {
    const res = await request(app).get('/products?category=audio');
    expect(res.body).toHaveLength(1);
    expect(res.body[0].name).toBe('Noise Cancelling Headphones');
  });

  it('reports health', async () => {
    const res = await request(app).get('/health');
    expect(res.body).toEqual({ status: 'UP', service: 'products-api' });
  });

  it('renames price when the breaking change switch is on', async () => {
    const breaking = createProductsApp({ repository, breakingChange: true });
    const res = await request(breaking).get('/products/1');
    expect(res.body.price).toBeUndefined();
    expect(res.body.priceInCents).toBe(8999);
  });

  it('repository supports upsert, remove and clear', () => {
    repository.upsert({
      id: 50,
      name: 'Mouse',
      category: 'accessories',
      price: 20,
      currency: 'USD',
      inStock: true,
    });
    expect(repository.findById(50)?.name).toBe('Mouse');
    repository.remove(50);
    expect(repository.findById(50)).toBeUndefined();
    repository.clear();
    expect(repository.list()).toHaveLength(0);
  });
});
