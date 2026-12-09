import { createBffApp } from './app';
import { OrdersClient } from './clients/orders-client';
import { ProductsClient } from './clients/products-client';
import { ShopService } from './service';

const port = Number(process.env.PORT ?? 3000);
const productsUrl = process.env.PRODUCTS_API_URL ?? 'http://localhost:3001';
const ordersUrl = process.env.ORDERS_API_URL ?? 'http://localhost:3002';
const token = process.env.ORDERS_API_TOKEN ?? 'valid-token';

const service = new ShopService(
  new ProductsClient(productsUrl),
  new OrdersClient(ordersUrl, token),
);

createBffApp({ service }).listen(port, () => {
  console.log(`web-bff listening on http://localhost:${port}`);
});
