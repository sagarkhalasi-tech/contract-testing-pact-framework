import SwaggerParser from '@apidevtools/swagger-parser';
import path from 'node:path';
import { OPENAPI_DIR } from './helpers/openapi';

describe('OpenAPI documents', () => {
  it.each(['products-api.yaml', 'orders-api.yaml'])(
    '%s is a valid OpenAPI 3 document',
    async (file) => {
      const api = await SwaggerParser.validate(path.join(OPENAPI_DIR, file));
      expect((api as { openapi: string }).openapi).toMatch(/^3\./);
    },
  );
});
