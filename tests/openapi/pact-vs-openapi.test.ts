import {
  checkPactAgainstSpec,
  findOperation,
  loadSpec,
  readHttpInteractions,
  Spec,
} from './helpers/openapi';

/**
 * "Consumer side" of the OpenAPI check: do the consumer expectations (pact files)
 * fit the provider's OpenAPI document? This is the idea of bi-directional contract testing,
 * done locally with plain code. It needs the pacts from `npm run test:contract:consumer`.
 */
describe.each([
  ['products-api', 'web-bff-products-api.json', 'products-api.yaml'],
  ['orders-api', 'web-bff-orders-api.json', 'orders-api.yaml'],
])('web-bff pact vs %s OpenAPI', (_name, pactFile, specFile) => {
  let spec: Spec;
  beforeAll(async () => {
    spec = await loadSpec(specFile);
  });

  it('every pact interaction fits the spec', () => {
    const interactions = readHttpInteractions(pactFile);
    expect(interactions.length).toBeGreaterThan(0);
    expect(checkPactAgainstSpec(spec, interactions)).toEqual([]);
  });
});

describe('drift detection', () => {
  it('flags a spec that renamed price to priceInCents', async () => {
    const spec = await loadSpec('products-api.yaml');
    const product = findOperation(spec, 'get', '/products/1')?.operation.responses['200'].content?.[
      'application/json'
    ].schema as { required: string[]; properties: Record<string, unknown> };
    product.required = product.required.map((f) => (f === 'price' ? 'priceInCents' : f));
    product.properties.priceInCents = { type: 'integer' };

    const problems = checkPactAgainstSpec(spec, readHttpInteractions('web-bff-products-api.json'));
    expect(problems.join('\n')).toContain("must have required property 'priceInCents'");
  });
});
