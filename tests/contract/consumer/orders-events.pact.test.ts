import { MatchersV3 } from '@pact-foundation/pact';
import {
  NotificationStore,
  handleOrderShipped,
  OrderShippedMessage,
} from '../../../src/bff/events/order-shipped-handler';
import { ISO_EXAMPLE, ISO_MILLIS_FORMAT, ORDER_ID } from '../helpers/fixtures';
import { createPact, ORDERS_API } from '../helpers/pact';

const { integer, string, regex, datetime } = MatchersV3;

/**
 * Message (event) contract. There is no HTTP here: the BFF only promises it can read
 * an `order.shipped` message. The Orders API must prove it can produce such a message.
 */
describe('web-bff <- orders-api contract (message: order.shipped)', () => {
  const pact = createPact(ORDERS_API);

  it('turns an order.shipped event into a notification', async () => {
    await pact
      .addAsynchronousInteraction()
      .given('order 5c1d3e5a was shipped', { orderId: ORDER_ID })
      .expectsToReceive('an order shipped event', (b) =>
        b
          .withJSONContent({
            eventType: 'order.shipped',
            orderId: regex(/^[0-9a-f-]{36}$/, ORDER_ID),
            userId: integer(7),
            trackingNumber: string('TRK123456'),
            carrier: string('DHL'),
            shippedAt: datetime(ISO_MILLIS_FORMAT, ISO_EXAMPLE),
          })
          .withMetadata({ contentType: 'application/json' }),
      )
      .executeTest(async (message) => {
        const store = new NotificationStore();
        handleOrderShipped(message.contents.content as unknown as OrderShippedMessage, store);
        const notifications = store.forUser(7);
        expect(notifications).toHaveLength(1);
        expect(notifications[0].message).toContain('TRK123456');
      });
  });
});
