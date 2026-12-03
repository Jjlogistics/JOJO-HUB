# JOJO HUB — Test Database Setup (`jojohub_test`)

## Overview

The backend test suite uses an isolated MongoDB test database named `jojohub_test`. Production settings are never used for tests, and test data never touches production.

## Required environment variables

Backend tests read these variables (see `backend/.env.example`):

| Variable | Purpose | Example |
|---|---|---|
| `MONGODB_URI` | Regular (dev) MongoDB connection | `mongodb+srv://.../jojohub_dev` |
| `MONGODB_DATABASE` | Regular database name (must differ from test) | `jojohub_dev` |
| `MONGODB_URI_TEST` | Dedicated, authenticated test MongoDB connection | `mongodb://jojohub_test_user:testpass123@localhost:27017/jojohub_test?authSource=admin` |
| `MONGODB_DATABASE_TEST` | Must be exactly `jojohub_test` | `jojohub_test` |
| `MONGODB_TEST_EXPECTED_HOST` | Host that `MONGODB_URI_TEST` must resolve to | `localhost` |

The test config resolver (`backend/src/config/mongoTestConfig.js`) enforces:
- `MONGODB_URI_TEST` must use a dedicated authenticated user (credentials required).
- `MONGODB_DATABASE_TEST` must equal `jojohub_test`.
- The database name inside `MONGODB_URI_TEST` (if present) must be `jojohub_test`.
- `MONGODB_DATABASE` (regular) must be configured and must not equal `jojohub_test`.
- `MONGODB_URI_TEST` must not reuse `MONGODB_URI`.
- The test and regular URIs must use dedicated database users (different usernames).
- `MONGODB_TEST_EXPECTED_HOST` must match the test URI host.

## Test isolation

- Tests connect to `jojohub_test` via `connectTestDatabase(env)`.
- Each test is responsible for cleaning the documents it inserts (in-memory fakes are used where possible; real-collection tests clear their own data).
- Tests do not share a shared mutable database state by default.

## Replica-set requirement (transactions)

Several backend features use MongoDB transactions (`withTransaction` in `backend/src/config/db.js`, order/cart checkout flows). MongoDB transactions require a **replica set** (or `mongos`); a standalone `mongod` rejects them with:

```
Transaction numbers are only allowed on a replica set member or mongos (code 20, IllegalOperation)
```

The test file `backend/test/session.transaction.test.js` exercises transaction commit, rollback, shared sessions, and cleanup. It can only pass against a replica set.

### Local replica-set setup instructions

Because this environment has no `mongod` binary installed, set up a local test replica set manually:

1. Install MongoDB Community Server (provides `mongod`).
2. Create data and log directories, e.g.:
   ```bash
   mkdir -p /data/mongo-test/rs0 /var/log/mongo-test
   ```
3. Start a single-node replica set on port 27017 with auth enabled:
   ```bash
   mongod --dbpath /data/mongo-test/rs0 \
     --logpath /var/log/mongo-test/mongod.log \
     --port 27017 --bind_ip 127.0.0.1 \
     --replSet testrs --auth --fork
   ```
4. Initialize the replica set (connect with `mongosh`):
   ```bash
   mongosh --port 27017 -u admin -p <admin-password> --authenticationDatabase admin
   rs.initiate({
     _id: "testrs",
     members: [{ _id: 0, host: "127.0.0.1:27017" }]
   })
   ```
5. Create the dedicated test user (readWrite on `jojohub_test` only):
   ```js
   use jojohub_test
   db.createUser({
     user: "jojohub_test_user",
     pwd: "testpass123",
     roles: [{ role: "readWrite", db: "jojohub_test" }]
   })
   ```
   Use a strong, unique password in place of `testpass123`.

6. Configure backend `.env`:
   ```
   MONGODB_URI_TEST=mongodb://jojohub_test_user:<password>@localhost:27017/jojohub_test?authSource=admin
   MONGODB_DATABASE_TEST=jojohub_test
   MONGODB_TEST_EXPECTED_HOST=localhost
   ```

7. Run the backend suite:
   ```bash
   cd backend && npm test
   ```

### If a replica set is not available

Transaction-dependent tests (`session.transaction.test.js`) will fail with `code 20 / IllegalOperation` on a standalone MongoDB. These are **environment-dependent failures**, not application bugs. Do not remove transaction logic or skip the tests to make them pass. Document the missing replica set as a known environment-dependent failure (see the completion report).

## Running the backend tests

```bash
cd backend
npm test            # node --test test/**/*.test.js
npm run indexes:test # node scripts/initIndexes.js --target-test
```

Tests run serially. Do not run the backend suite against a production MongoDB URI.
