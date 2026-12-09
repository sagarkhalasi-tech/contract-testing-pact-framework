import { NotFoundError, ValidationError } from '../../src/bff/errors';
import { ShopService } from '../../src/bff/service';

const keyboard = { id: 1, name: 'Keyboard', price: 10, currency: 'USD', inStock: true };
const dock = { id: 3, name: 'Dock', price: 50, currency: 'USD', inStock: false };

function build() {
  const products = {
    getProduct: jest.fn(async (id: number) => {
      if (id === 1) return keyboard;
      if (id === 3) return dock;
      throw new NotFoundError('nope');
    }),
    listProducts: jest.fn(async () => [keyboard, dock]),
  };
  const orders = {
    getOrder: jest.fn(async (id: string) => ({
      id,
      userId: 7,
      status: 'PENDING',
      items: [{ productId: 1, quantity: 3, unitPrice: 10 }],
      total: 30,
      createdAt: '2026-01-01T00:00:00.000Z',
    })),
    createOrder: jest.fn(async (o) => ({
      ...o,
      id: 'new',
      status: 'PENDING',
      total: 0,
      createdAt: 'x',
    })),
  };
  return { service: new ShopService(products, orders), products, orders };
}

describe('ShopService', () => {
  it('adds product names to order lines', async () => {
    const { service } = build();
    const details = await service.getOrderDetails('o-1');
    expect(details.lines).toEqual([{ productId: 1, name: 'Keyboard', quantity: 3, lineTotal: 30 }]);
  });

  it('uses the current product price when placing an order', async () => {
    const { service, orders } = build();
    await service.placeOrder({ userId: 7, items: [{ productId: 1, quantity: 2 }] });
    expect(orders.createOrder).toHaveBeenCalledWith({
      userId: 7,
      items: [{ productId: 1, quantity: 2, unitPrice: 10 }],
    });
  });

  it('refuses out of stock products', async () => {
    const { service, orders } = build();
    await expect(
      service.placeOrder({ userId: 7, items: [{ productId: 3, quantity: 1 }] }),
    ).rejects.toThrow(ValidationError);
    expect(orders.createOrder).not.toHaveBeenCalled();
  });

  it('refuses an empty order', async () => {
    const { service } = build();
    await expect(service.placeOrder({ userId: 7, items: [] })).rejects.toThrow(
      'items must not be empty',
    );
  });

  it('passes unknown products through as NotFoundError', async () => {
    const { service } = build();
    await expect(
      service.placeOrder({ userId: 7, items: [{ productId: 99, quantity: 1 }] }),
    ).rejects.toThrow(NotFoundError);
  });

  it('lists products', async () => {
    const { service } = build();
    expect(await service.listProducts()).toHaveLength(2);
    expect((await service.getProduct(1)).name).toBe('Keyboard');
  });
});
