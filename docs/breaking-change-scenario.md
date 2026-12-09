# Breaking change scenario

This page shows what happens when a provider team makes a change that breaks a consumer, and how `can-i-deploy` stops it.

## The situation

- `web-bff` (consumer) calls `GET /products/1` on `products-api` (provider) and **uses the field `price`**.
- This is written in the contract (`pacts/web-bff-products-api.json`):

  ```json
  { "id": 1, "name": "Mechanical Keyboard", "price": 89.99, "currency": "USD", "inStock": true }
  ```

- Version `demo-bff-1.0.0` of `web-bff` and version `demo-products-api-1.0.0` of `products-api` are in production.

## The change

A developer wants prices in cents and **renames `price` to `priceInCents`**. The code is in `src/products-api/app.ts`. It is behind the switch `BREAKING_CHANGE=true`, so `main` stays safe:

```ts
// breakingChange = true
const { price, ...rest } = product;
return { ...rest, priceInCents: Math.round(price * 100) };
```

The unit tests of `products-api` are still green. Only the contract test sees the problem.

## What the pipeline does

```mermaid
flowchart LR
  A["Developer renames price"] --> B["Provider verification"]
  B -->|"fails: price is missing"| C["Failed result goes to the Broker"]
  C --> D{"can-i-deploy products-api"}
  D -->|"no"| E["Blocked. Not deployed."]
```

## Run it yourself

```bash
npm run broker:up
npm run demo:breaking-change
npm run broker:down
```

The script does these steps:

| Step | What happens | Result |
| --- | --- | --- |
| 1 | Consumer tests create the pacts | pass |
| 2 | Publish the pacts as `web-bff` `demo-bff-1.0.0` (branch `main`) | published |
| 3 | Verify the good providers (`demo-products-api-1.0.0`) | pass |
| 4 | Record `web-bff` and both providers as deployed to `production` | recorded |
| 5 | Verify the **breaking** `products-api` (`demo-products-api-2.0.0-rename-price`) | **fails** |
| 6 | `can-i-deploy products-api` for the breaking version | **exit 1, "Computer says no"** |
| 7 | `can-i-deploy products-api` for the good version | exit 0, "Computer says yes" |

The script exits with 0 only when the breaking version is blocked. If the breaking version were allowed, the script would fail.

Typical output of step 5:

```text
$[0] -> Actual map is missing the following keys: price
```

Typical output of step 6:

```text
The verification for the pact between the version of web-bff currently in production (demo-bff-1.0.0)
and version demo-products-api-2.0.0-rename-price of products-api failed
Computer says no
```

## How to fix a real breaking change

1. **Do not deploy.** `can-i-deploy` already said no.
2. Talk to the consumer team.
3. Safe way (expand and contract):
   1. Add `priceInCents` and **keep** `price`. Contracts still pass. Deploy.
   2. The consumer changes to `priceInCents` and publishes a new pact. Deploy.
   3. When no deployed consumer needs `price` anymore, remove it. `can-i-deploy` now says yes.

## Where to see it in CI

The job `breaking-change-demo` in `.github/workflows/ci.yml` runs this script on a fresh Broker. It is green only when the breaking change is blocked.
