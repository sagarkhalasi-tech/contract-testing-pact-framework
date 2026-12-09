import { createProductsApp } from './app';

const port = Number(process.env.PORT ?? 3001);
const breakingChange = process.env.BREAKING_CHANGE === 'true';

createProductsApp({ breakingChange }).listen(port, () => {
  console.log(
    `products-api listening on http://localhost:${port} (breakingChange=${breakingChange})`,
  );
});
