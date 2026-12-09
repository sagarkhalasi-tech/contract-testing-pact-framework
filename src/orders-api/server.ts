import { createOrdersApp } from './app';

const port = Number(process.env.PORT ?? 3002);

createOrdersApp({ validToken: process.env.ORDERS_API_TOKEN ?? 'valid-token' }).listen(port, () => {
  console.log(`orders-api listening on http://localhost:${port}`);
});
