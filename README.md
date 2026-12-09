# contract-testing-pact-framework

[![CI](https://github.com/sagarkhalasi-tech/contract-testing-pact-framework/actions/workflows/ci.yml/badge.svg)](https://github.com/sagarkhalasi-tech/contract-testing-pact-framework/actions/workflows/ci.yml)

A complete, runnable example of **consumer-driven contract testing** with [Pact](https://docs.pact.io).

Everything runs on your machine. There is a small shop system (one web BFF and two APIs), Pact tests for HTTP and for events, a local Pact Broker, and a CI pipeline with `can-i-deploy`.

**Tech:** Node.js 22, TypeScript, Express, Jest, pact-js v17 (Pact spec V4), Pact Broker (Docker), GitHub Actions.

## Contents

1. [What is contract testing?](#1-what-is-contract-testing)
2. [Why use it? Contract tests vs E2E and integration tests](#2-why-use-it)
3. [The example system](#3-the-example-system)
4. [Quickstart](#4-quickstart)
5. [How the contract tests work](#5-how-the-contract-tests-work)
6. [Pact Broker and `can-i-deploy`](#6-pact-broker-and-can-i-deploy)
7. [Breaking change scenario](#7-breaking-change-scenario)
8. [OpenAPI check (for comparison)](#8-openapi-check-for-comparison)
9. [CI pipeline](#9-ci-pipeline)
10. [Folder structure](#10-folder-structure)
11. [Test counts and npm scripts](#11-test-counts-and-npm-scripts)
12. [Good practices and common mistakes](#12-good-practices-and-common-mistakes)

---

## 1. What is contract testing?

Two services talk to each other. One is the **consumer** (it sends a request). The other is the **provider** (it sends the response).

A **contract** is a file that says: *"When I send this request, I expect this kind of response."*

In **consumer-driven** contract testing, the consumer writes the contract. Then two things happen:

1. **Consumer side:** the consumer tests run against a fake provider (a mock) built from the contract. This proves the consumer code can work with that response.
2. **Provider side:** the provider replays the same requests on the real code. This proves the provider really gives that response.

If both sides pass, the two services fit together. No need to start both of them in the same test.

Simple words for the main ideas:

| Word | Meaning |
| --- | --- |
| Consumer | The service that calls another service (here: `web-bff`) |
| Provider | The service that is called (here: `products-api`, `orders-api`) |
| Pact file | The contract, a JSON file written by the consumer tests |
| Provider state | The data the provider must have for one test, for example "product 1 exists" |
| Matcher | A flexible rule, for example "any integer" instead of the exact number `1` |
| Pact Broker | A server that stores contracts and verification results |
| `can-i-deploy` | A check that says if a version is safe to deploy |

## 2. Why use it?

Contract tests find "these two services do not fit anymore" problems **early, fast, and without a shared test environment**.

| | Unit test | Contract test | Integration test | End-to-end (E2E) test |
| --- | --- | --- | --- | --- |
| What is tested | One function or class | The message between 2 services | Real services working together | The whole system, often through the UI |
| Needs other services running? | No | **No** (mock and replay) | Yes | Yes, all of them |
| Speed | Very fast | **Fast** (seconds) | Slow | Very slow |
| Stable (not flaky)? | Yes | **Yes** | Sometimes | Often flaky |
| Finds API mismatch? | No | **Yes, exactly this** | Yes, late | Yes, very late |
| Tells you *which* service broke? | Yes | **Yes** | Sometimes | Rarely |
| Can block a deployment? | No | **Yes, with `can-i-deploy`** | Hard | Hard |

**Contract tests do not replace everything.** They do not check business rules inside a service (use unit tests) and they do not check the full user journey (keep a few E2E tests). They check one thing very well: *the agreement between services*.

## 3. The example system

A small online shop. Everything is in memory, so it starts in a second.

| Service | Role | Port | What it does |
| --- | --- | --- | --- |
| `web-bff` | **Consumer** | 3000 | Backend for the web page. Joins data from the other two services. |
| `products-api` | **Provider** | 3001 | Product catalog: `GET /products`, `GET /products/:id` |
| `orders-api` | **Provider** | 3002 | `POST /orders`, `GET /orders/:id` (needs a Bearer token). Also publishes the `order.shipped` event. |

Contracts in this repo:

| Consumer | Provider | Type | Interactions |
| --- | --- | --- | --- |
| web-bff | products-api | HTTP | get one product, 404 for missing product, list by category |
| web-bff | orders-api | HTTP | get order, 404, 401 with expired token, create order (201), invalid order (400) |
| web-bff | orders-api | Message | `order.shipped` event |

### System architecture

```mermaid
flowchart LR
  user(["Browser / web app"]) --> bff["web-bff<br/>consumer, port 3000"]
  bff -->|"HTTP: products"| products["products-api<br/>provider, port 3001"]
  bff -->|"HTTP: orders with Bearer token"| orders["orders-api<br/>provider, port 3002"]
  orders -.->|"event: order.shipped"| bff

  subgraph contracts ["Contract testing"]
    pact[("Pact files<br/>pacts folder")]
    broker[("Pact Broker<br/>port 9292")]
  end

  bff -.->|"consumer tests write"| pact
  pact -.->|"publish"| broker
  broker -.->|"verify"| products
  broker -.->|"verify"| orders
```

## 4. Quickstart

You need **Node.js 20 or newer**. Docker is only needed for the Pact Broker steps.

```bash
git clone https://github.com/sagarkhalasi-tech/contract-testing-pact-framework.git
cd contract-testing-pact-framework
npm ci
```

### Step A. Run all tests (no Docker)

```bash
npm test
```

This runs, in order: unit tests, consumer contract tests (creates `pacts/*.json`), provider verification (reads the pact files), and the OpenAPI checks.

Run the parts one by one:

```bash
npm run test:unit                  # unit tests
npm run test:contract:consumer     # consumer side: writes ./pacts
npm run test:contract:provider     # provider side: verifies ./pacts
npm run test:openapi               # OpenAPI checks (needs ./pacts)
npm run lint && npm run typecheck
```

### Step B. Run the shop locally (optional)

Open three terminals:

```bash
npm run start:products   # http://localhost:3001
npm run start:orders     # http://localhost:3002
npm run start:bff        # http://localhost:3000
```

```bash
curl http://localhost:3000/api/products/1
curl -X POST http://localhost:3000/api/orders \
  -H 'Content-Type: application/json' \
  -d '{"userId": 7, "items": [{"productId": 1, "quantity": 2}]}'
```

### Step C. Use the Pact Broker (needs Docker)

```bash
npm run broker:up                                # start Broker + Postgres, UI: http://localhost:9292
npm run test:contract:consumer                   # create pacts
npm run pact:publish                             # publish pacts to the Broker
npm run pact:verify                              # verify providers, send results to the Broker
npm run pact:can-i-deploy -- products-api production
npm run pact:record-deployment -- products-api production
npm run broker:down                              # stop and delete data
```

### Step D. See a breaking change get blocked (needs Docker)

```bash
npm run broker:up
npm run demo:breaking-change
npm run broker:down
```

## 5. How the contract tests work

### 5.1 Consumer tests (`tests/contract/consumer`)

The test describes one interaction with the `PactV4` API. Pact starts a mock server, and the **real client code** of the BFF calls it.

```ts
await pact
  .addInteraction()
  .given('product 1 exists')                       // provider state
  .uponReceiving('a request for product 1')
  .withRequest('GET', '/products/1')
  .willRespondWith(200, (b) => b.jsonBody(like({   // matchers, not exact values
    id: integer(1),
    name: string('Mechanical Keyboard'),
    price: decimal(89.99),
    currency: regex(/^[A-Z]{3}$/, 'USD'),
    inStock: boolean(true),
  })))
  .executeTest(async (mock) => {
    const product = await new ProductsClient(mock.url).getProduct(1);
    expect(product.id).toBe(1);
  });
```

Ideas used in the tests:

- **Matchers** (`like`, `eachLike`, `integer`, `decimal`, `regex`, `datetime`): the contract says "an integer", not "exactly 1". Provider data can change without breaking the contract.
- **Only what the consumer uses:** the BFF reads 5 product fields, so the contract lists 5 fields. The provider may add more fields at any time.
- **Error cases are contracts too:** 404, 400 and 401 are tested, not only the happy path.
- **Auth header:** the contract uses an example token (`test-token`). The provider test swaps it for a real one.

### 5.2 Message (event) contract

For events there is no HTTP. The consumer says: *"I can read a message that looks like this."* The test in `orders-events.pact.test.ts` runs the real handler on the example message. The provider proves it can produce that message.

### 5.3 Provider verification (`tests/contract/provider`)

The `Verifier` replays each request from the pact file on the real provider app.

- **State handlers** prepare data for each interaction, for example `'product 1 exists'` puts product 1 in the in-memory store.
- **`requestFilter`** changes the example token to a real token. The "expired token" interaction is left alone, so it still gets its `401`.
- **`messageProviders`** build the real `order.shipped` event for the message contract.
- **Pact source:** local pact files by default. When `PACT_BROKER_BASE_URL` is set, pacts come from the Broker (selectors: main branch, matching branch, deployed or released) and results are published back.

### Contract flow

```mermaid
sequenceDiagram
  autonumber
  participant C as Consumer test, web-bff
  participant M as Pact mock server
  participant F as Pact file
  participant B as Pact Broker
  participant V as Pact Verifier
  participant P as Provider, real app

  C->>M: Run real client code against the mock
  M-->>C: Response taken from the contract
  M->>F: Write the contract
  F->>B: Publish pact with version and branch
  V->>B: Fetch pacts using consumer version selectors
  loop each interaction in the pact
    V->>P: Set the provider state
    V->>P: Replay the real request
    P-->>V: Real response
    V->>V: Compare with the contract using matchers
  end
  V->>B: Publish the verification result
  Note over B: can-i-deploy reads these results
```

## 6. Pact Broker and `can-i-deploy`

`docker-compose.yml` starts the official Pact Broker and Postgres. The helper script `scripts/pact-broker.sh` wraps the Pact CLI (`pact broker ...`) so local runs and CI use the same commands.

| Step | Command | What it does |
| --- | --- | --- |
| Publish | `pact broker publish` | Sends the pact files with the consumer version and branch |
| Verify | provider tests with `PUBLISH_VERIFICATION_RESULT=true` | Verifies and sends the result with the provider version |
| Can I deploy? | `pact broker can-i-deploy` | Exit code 0 only if this version has successful verifications with everything in the environment |
| Record deployment | `pact broker record-deployment` | Tells the Broker which version now runs in an environment |

**Why `record-deployment` matters:** `can-i-deploy --to-environment production` compares your version with the versions that are *recorded* in production. No record means nothing to compare with.

> **Note about CI:** the Broker in CI is new for each run, so "production" starts empty. The pipeline first records the providers as deployed, then checks the consumer. In a real company you use one long-living Broker, and you record a deployment only after a real deployment.

## 7. Breaking change scenario

Full story: [docs/breaking-change-scenario.md](docs/breaking-change-scenario.md).

Short version:

1. `web-bff` reads `price` from `products-api`. This is in the contract.
2. A developer renames `price` to `priceInCents` in `products-api`.
3. Provider verification **fails**: `Actual map is missing the following keys: price`.
4. `can-i-deploy products-api` says **no**, so the change cannot go to production.

The `main` branch stays green because the breaking version is only a switch (`BREAKING_CHANGE=true`) used by the demo. The CI job `breaking-change-demo` passes only when the Broker **blocks** the change.

## 8. OpenAPI check (for comparison)

The folder `openapi/` has an OpenAPI 3 document for each provider. The tests in `tests/openapi` do two checks:

1. **Provider check:** real responses from the provider follow the OpenAPI schema.
2. **Consumer check:** the examples in the pact files (what the consumer expects) fit the OpenAPI schema. This is the idea behind *bi-directional contract testing*.

| | Pact (consumer-driven) | OpenAPI schema check |
| --- | --- | --- |
| Who writes it | Consumer tests | Provider team |
| Describes | Only what this consumer uses | Everything the API can do |
| Proves | Real provider can serve each expectation (replay) | Responses fit the documented schema |
| Provider states and data | Yes | No |
| Messages and events | Yes | No (use AsyncAPI) |
| Effort | More setup | Low if you already have a spec |

They work well together. Pact proves real behaviour for each consumer. The OpenAPI check catches drift between the written spec, the real API and the consumers. A test also shows drift detection: rename `price` in the spec and the pact check fails.

## 9. CI pipeline

Workflow: [.github/workflows/ci.yml](.github/workflows/ci.yml). It runs on every pull request and on every push to `main`.

| Job | What it does |
| --- | --- |
| `quality` | Lint, typecheck, unit tests |
| `consumer-contract-tests` | Consumer tests, uploads the pact files |
| `provider-verification` | Verifies providers with the local pact files |
| `openapi-contract-check` | Provider responses and pacts against the OpenAPI documents |
| `pact-broker-pipeline` | Starts the Broker with Docker Compose: publish, verify, `can-i-deploy`, `record-deployment` |
| `breaking-change-demo` | Proves that `can-i-deploy` blocks a breaking change |

```mermaid
flowchart TD
  A["Push or pull request"] --> Q["Lint, typecheck, unit tests"]
  A --> B["Start Pact Broker with docker compose"]
  B --> C["1. Consumer tests create pacts"]
  C --> D["2. Publish pacts to the Broker"]
  D --> E["3. Provider verification, publish results"]
  E --> F{"4. can-i-deploy providers"}
  F -->|"yes"| G["5. record-deployment providers"]
  F -->|"no"| X["Stop: pipeline fails"]
  G --> H{"6. can-i-deploy web-bff"}
  H -->|"yes"| I["7. record-deployment web-bff"]
  H -->|"no"| X
  C --> O["OpenAPI check: pacts and responses vs spec"]
```

## 10. Folder structure

```text
.
├── .github/workflows/ci.yml        CI pipeline
├── docker-compose.yml              Local Pact Broker + Postgres
├── openapi/                        OpenAPI documents of the two providers
├── docs/
│   └── breaking-change-scenario.md Step by step breaking change story
├── scripts/
│   ├── pact-broker.sh              wait / publish / verify / can-i-deploy / record-deployment
│   └── demo-breaking-change.sh     Breaking change demo (must be blocked)
├── src/
│   ├── bff/                        Consumer: clients, service, routes, event handler
│   ├── orders-api/                 Provider: orders routes, auth, order.shipped event
│   └── products-api/               Provider: product routes (has the breaking change switch)
├── tests/
│   ├── unit/                       Unit tests
│   ├── contract/
│   │   ├── consumer/               Pact consumer tests (HTTP + message)
│   │   ├── provider/               Pact provider verification
│   │   └── helpers/                Shared pact setup, fixtures, verifier options
│   └── openapi/                    Spec validity, provider conformance, pact vs spec
├── jest.config.js                  4 Jest projects: unit, consumer, provider, openapi
├── eslint.config.mjs
└── tsconfig.json
```

## 11. Test counts and npm scripts

| Suite | Tests |
| --- | --- |
| Unit | 32 |
| Consumer contracts (HTTP 8, message 1) | 9 |
| Provider verification (runs every interaction of the pacts) | 2 |
| OpenAPI | 12 |
| **Total** | **55** |

| Script | Purpose |
| --- | --- |
| `npm test` | Unit, contract and OpenAPI tests |
| `npm run test:unit` / `test:contract:consumer` / `test:contract:provider` / `test:openapi` | One suite |
| `npm run lint`, `npm run typecheck` | Static checks |
| `npm run broker:up` / `broker:down` | Start or stop the local Broker |
| `npm run pact:publish` / `pact:verify` | Publish pacts, verify and publish results |
| `npm run pact:can-i-deploy -- <app> [env]` | Deployment check |
| `npm run pact:record-deployment -- <app> [env]` | Record a deployment |
| `npm run demo:breaking-change` | Breaking change demo |

## 12. Good practices and common mistakes

- **Use matchers, not exact values.** Exact values make contracts break for no reason.
- **Test only what you use.** Do not copy the whole provider response into the contract.
- **A contract is not a full API test.** Do not test business rules here.
- **Keep provider states small and clear.** One sentence, one data setup.
- **Version with the git commit and give a branch name.** The Broker needs both.
- **Always run `can-i-deploy` before deployment** and `record-deployment` after it.
- **Fix the contract together.** When verification fails, talk to the other team. The failure is the start of that talk.

## License

MIT
