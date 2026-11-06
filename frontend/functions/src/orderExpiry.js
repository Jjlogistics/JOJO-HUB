import { withProjectIsolation } from './sandboxIsolation.js'

// The scheduled expiry mutates orders, reserved stock and promotion claims, so
// it is refused outside the allowed projects before it touches anything.
//
// The project identity check is the same guard the callable factories use
// (src/sandboxIsolation.js). The security logic is not re-implemented here:
// this module only decides what runs once the guard has allowed the project.
//
// The runtime environment and the repository are injected so the guard can be
// exercised without a Cloud Runtime environment and without Firestore. When
// `env` is omitted the guard falls back to the process environment, which is
// what the deployed function relies on.
export function createOrderExpiryHandler({ repository, env, now = () => new Date(), limit = 100 }) {
  return async () => {
    await withProjectIsolation(async () => {
      const result = await repository.expireUnpaidOrders(now(), limit)
      console.info('Unpaid-order expiry run completed', result)
    }, env)()
  }
}
