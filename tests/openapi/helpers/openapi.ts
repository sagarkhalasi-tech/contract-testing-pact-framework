import fs from 'node:fs';
import path from 'node:path';
import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

export interface Operation {
  parameters?: { name: string; in: string; required?: boolean }[];
  requestBody?: { content: Record<string, { schema: object }> };
  responses: Record<string, { content?: Record<string, { schema: object }> }>;
}
export interface Spec {
  paths: Record<string, Record<string, Operation>>;
}

export const OPENAPI_DIR = path.resolve(process.cwd(), 'openapi');
export const PACT_DIR = path.resolve(process.cwd(), 'pacts');

/** Load a spec with all $ref values resolved. */
export async function loadSpec(file: string): Promise<Spec> {
  return (await SwaggerParser.dereference(path.join(OPENAPI_DIR, file))) as unknown as Spec;
}

const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);

export function validateAgainst(schema: object, data: unknown): string[] {
  const validate = ajv.compile(schema);
  if (validate(data)) return [];
  return (validate.errors ?? []).map((e) => `${e.instancePath || '(root)'} ${e.message}`);
}

/** Find the operation for a real path like /products/1 in a template list like /products/{id}. */
export function findOperation(
  spec: Spec,
  method: string,
  requestPath: string,
): { template: string; operation: Operation } | undefined {
  for (const [template, item] of Object.entries(spec.paths)) {
    const regex = new RegExp(`^${template.replace(/\{[^}]+\}/g, '[^/]+')}$`);
    const operation = item[method.toLowerCase()];
    if (regex.test(requestPath) && operation) return { template, operation };
  }
  return undefined;
}

export function jsonSchemaOf(content?: Record<string, { schema: object }>): object | undefined {
  return content?.['application/json']?.schema;
}

/** The pact body can be a plain value or { content }. This returns the JSON example. */
function bodyOf(body: unknown): unknown {
  if (body && typeof body === 'object' && 'content' in (body as object)) {
    return (body as { content: unknown }).content;
  }
  return body;
}

interface PactHttpInteraction {
  type?: string;
  description: string;
  request: { method: string; path: string; body?: unknown };
  response: { status: number; body?: unknown };
}

export function readHttpInteractions(pactFile: string): PactHttpInteraction[] {
  const file = path.join(PACT_DIR, pactFile);
  if (!fs.existsSync(file)) {
    throw new Error(`${file} not found. Run "npm run test:contract:consumer" first.`);
  }
  const pact = JSON.parse(fs.readFileSync(file, 'utf8')) as { interactions: PactHttpInteraction[] };
  return pact.interactions.filter((i) => !i.type || i.type === 'Synchronous/HTTP');
}

/**
 * Check every HTTP interaction of a pact against an OpenAPI spec.
 * Returns a list of problems. An empty list means "the consumer expectations fit the spec".
 */
export function checkPactAgainstSpec(spec: Spec, interactions: PactHttpInteraction[]): string[] {
  const problems: string[] = [];
  for (const i of interactions) {
    const label = `"${i.description}"`;
    const found = findOperation(spec, i.request.method, i.request.path);
    if (!found) {
      problems.push(`${label}: ${i.request.method} ${i.request.path} is not in the spec`);
      continue;
    }
    const response = found.operation.responses[String(i.response.status)];
    if (!response) {
      problems.push(`${label}: status ${i.response.status} is not documented`);
      continue;
    }
    const responseSchema = jsonSchemaOf(response.content);
    if (responseSchema && i.response.body !== undefined) {
      for (const e of validateAgainst(responseSchema, bodyOf(i.response.body))) {
        problems.push(`${label}: response body ${e}`);
      }
    }
    const requestSchema = jsonSchemaOf(found.operation.requestBody?.content);
    if (requestSchema && i.request.body !== undefined) {
      for (const e of validateAgainst(requestSchema, bodyOf(i.request.body))) {
        problems.push(`${label}: request body ${e}`);
      }
    }
  }
  return problems;
}
