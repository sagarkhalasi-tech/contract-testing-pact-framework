import path from 'node:path';
import { PactV4, SpecificationVersion } from '@pact-foundation/pact';

export const CONSUMER = 'web-bff';
export const PRODUCTS_API = 'products-api';
export const ORDERS_API = 'orders-api';

/** Pact files are written here. The provider tests and the broker publish step read them. */
export const PACT_DIR = path.resolve(process.cwd(), 'pacts');

export function createPact(provider: string): PactV4 {
  return new PactV4({
    consumer: CONSUMER,
    provider,
    dir: PACT_DIR,
    spec: SpecificationVersion.SPECIFICATION_VERSION_V4,
    logLevel: 'warn',
  });
}
