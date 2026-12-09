import path from 'node:path';
import type { VerifierOptions } from '@pact-foundation/pact';
import { CONSUMER, PACT_DIR } from './pact';

/** The token the Orders API really accepts. Consumer tests use a different example token. */
export const PROVIDER_VALID_TOKEN = 'valid-token';

/**
 * Where do the pacts come from?
 *  - Local mode (default): the pact files written by the consumer tests in ./pacts
 *  - Broker mode (PACT_BROKER_BASE_URL is set): fetch pacts with consumer version selectors
 *    and optionally publish the verification result back to the broker.
 */
export function pactSourceOptions(provider: string): Partial<VerifierOptions> {
  const brokerUrl = process.env.PACT_BROKER_BASE_URL;
  if (!brokerUrl) {
    return { pactUrls: [path.join(PACT_DIR, `${CONSUMER}-${provider}.json`)] };
  }
  return {
    pactBrokerUrl: brokerUrl,
    // Only set credentials when they exist (a local broker has none).
    ...(process.env.PACT_BROKER_USERNAME && {
      pactBrokerUsername: process.env.PACT_BROKER_USERNAME,
      pactBrokerPassword: process.env.PACT_BROKER_PASSWORD,
    }),
    consumerVersionSelectors: [
      { mainBranch: true },
      { matchingBranch: true },
      { deployedOrReleased: true },
    ],
    failIfNoPactsFound: true,
    publishVerificationResult: process.env.PUBLISH_VERIFICATION_RESULT === 'true',
    providerVersion: process.env.PROVIDER_VERSION ?? 'local-dev',
    providerVersionBranch: process.env.PROVIDER_BRANCH ?? 'local',
  };
}
