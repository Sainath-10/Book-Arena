/**
 * Authentication / session tests.
 *
 * Runs the real Express app against an in-memory MongoDB, so cookie handling,
 * JWT verification, session rotation and the role/ownership guards are all
 * exercised through HTTP rather than by calling service functions directly.
 *
 *   npm test --prefix server        (or: node --test tests/auth.test.js)
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';

import User from '../src/models/User.js';
import Session from '../src/models/Session.js';
import Facility from '../src/models/Facility.js';
import { env } from '../src/config/env.js';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '../src/utils/cookies.js';

let app;
let mongo;

/** All Set-Cookie headers from a response, keyed by cookie name. */
function cookiesFrom(response) {
  const map = {};
  for (const header of response.headers['set-cookie'] || []) {
    const [pair] = header.split(';');
    const index = pair.indexOf('=');
    const name = pair.slice(0, index);
    map[name] = {
      pair,
      raw: header,
      value: decodeURIComponent(pair.slice(index + 1)),
    };
  }
  return map;
}

function accessPair(response) {
  const cookie = cookiesFrom(response)[ACCESS_COOKIE];
  assert.ok(cookie, 'expected an access cookie');
  return cookie.pair;
}

const idOf = (response) => response.body.data.user.id || response.body.data.user._id;

function refreshPair(response) {
  const cookie = cookiesFrom(response)[REFRESH_COOKIE];
  assert.ok(cookie, 'expected a refresh cookie');
  return cookie.pair;
}

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

let counter = 0;
function newAccount(overrides = {}) {
  counter += 1;
  return {
    name: `Test Player ${counter}`,
    username: `player_${counter}`,
    email: `player_${counter}@example.com`,
    phone: `98765${String(10000 + counter).slice(-5)}`,
    password: 'Password123',
    role: 'customer',
    ...overrides,
  };
}

// Return the supertest `Test` (not a promise) so `.expect()` can be chained.
function register(account) {
  return request(app).post('/api/auth/register').send(account);
}

function login(email, password) {
  return request(app).post('/api/auth/login').send({ email, password });
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri('bookarena_auth_test'));
  // Unique indexes must exist for the duplicate-account assertions to be real.
  await Promise.all([User.init(), Session.init()]);
  const module = await import('../src/app.js');
  app = module.default;
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe('registration', () => {
  test('creates an account, hashes the password and never returns it', async () => {
    const account = newAccount();
    const response = await register(account).expect(201);

    assert.equal(response.body.data.user.email, account.email);
    assert.equal(response.body.data.user.username, account.username);
    assert.equal(response.body.data.user.phone, `+91${account.phone.slice(0, 10)}`);
    assert.equal(response.body.data.user.password, undefined);
    assert.equal(response.body.data.user.passwordHash, undefined);

    const stored = await User.findOne({ email: account.email }).select('+password');
    assert.ok(stored, 'user should be persisted');
    assert.match(stored.password, /^\$2[aby]\$/);
    assert.notEqual(stored.password, account.password);
    assert.equal(await stored.comparePassword(account.password), true);

    // Registering signs the account in straight away.
    const cookies = cookiesFrom(response);
    assert.ok(cookies[ACCESS_COOKIE]);
    assert.ok(cookies[REFRESH_COOKIE]);
  });

  test('refresh tokens are stored only as a hash inside a session record', async () => {
    const account = newAccount();
    const response = await register(account).expect(201);

    const refresh = cookiesFrom(response)[REFRESH_COOKIE];
    const sessions = await Session.find({ user: idOf(response) });
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0].tokenHash, sha256(refresh.value));
    assert.notEqual(sessions[0].tokenHash, refresh.value);
    assert.equal(sessions[0].revokedAt, null);
    assert.ok(sessions[0].expiresAt > new Date());
  });

  test('cookies are HttpOnly, and the refresh cookie is scoped to /api/auth', async () => {
    const response = await register(newAccount()).expect(201);
    const cookies = cookiesFrom(response);

    assert.match(cookies[ACCESS_COOKIE].raw, /HttpOnly/i);
    assert.match(cookies[ACCESS_COOKIE].raw, /Path=\//i);
    assert.match(cookies[REFRESH_COOKIE].raw, /HttpOnly/i);
    assert.match(cookies[REFRESH_COOKIE].raw, /Path=\/api\/auth/i);
    // SameSite is Lax in development, None+Secure in production.
    assert.match(cookies[REFRESH_COOKIE].raw, env.isProduction ? /Secure/i : /SameSite=Lax/i);
  });

  test('rejects a duplicate username case-insensitively', async () => {
    const first = await register(newAccount({ username: 'CaseUser_1' })).expect(201);
    assert.ok(first.body.data.user);

    const duplicate = await register(
      newAccount({ username: 'caseuser_1' })
    ).expect(409);

    assert.equal(duplicate.body.code, 'USERNAME_EXISTS');
    assert.ok(duplicate.body.errors.username);
  });

  test('rejects invalid usernames, phones and short passwords', async () => {
    const badUsername = await register(newAccount({ username: 'bad name!' })).expect(400);
    assert.equal(badUsername.body.code, 'VALIDATION_ERROR');

    const badPhone = await register(newAccount({ phone: '12345' })).expect(400);
    assert.ok(badPhone.body.errors.phone);

    const shortPassword = await register(newAccount({ password: 'short' })).expect(400);
    assert.ok(shortPassword.body.errors.password);
  });

  test('does not allow public registration as an admin', async () => {
    await register(newAccount({ role: 'admin' })).expect(400);
  });
});

describe('login', () => {
  test('accepts the right password and rejects the wrong one generically', async () => {
    const account = newAccount();
    await register(account).expect(201);

    const ok = await login(account.email, account.password).expect(200);
    assert.equal(ok.body.data.user.email, account.email);
    assert.equal(ok.body.data.user.password, undefined);

    const wrong = await login(account.email, 'not-the-password').expect(401);
    assert.equal(wrong.body.code, 'INVALID_CREDENTIALS');
    assert.equal(wrong.body.message, 'Email or password is incorrect');

    const missing = await login('nobody@example.com', 'Password123').expect(401);
    assert.equal(missing.body.message, wrong.body.message, 'must not reveal which part failed');
  });
});

describe('access token verification', () => {
  test('a valid access cookie reaches /me but a tampered one does not', async () => {
    const response = await register(newAccount()).expect(201);
    const pair = accessPair(response);

    const me = await request(app).get('/api/auth/me').set('Cookie', pair).expect(200);
    assert.ok(me.body.data.user.email);

    const cookie = cookiesFrom(response)[ACCESS_COOKIE];
    const [header, payload, signature] = cookie.value.split('.');
    const forged = jwt.sign(
      { sub: me.body.data.user.id, role: 'admin', type: 'access' },
      'not-the-server-secret',
      { expiresIn: 60 }
    );

    await request(app)
      .get('/api/auth/me')
      .set('Cookie', `${ACCESS_COOKIE}=${[header, payload, forged.split('.')[2]].join('.')}`)
      .expect(401);

    await request(app).get('/api/auth/me').expect(401);
    assert.ok(signature);
  });

  test('an expired access token is rejected', async () => {
    const response = await register(newAccount()).expect(201);
    const userId = idOf(response);

    const expired = jwt.sign(
      { sub: userId, userId, role: 'customer', type: 'access' },
      env.jwtSecret,
      { expiresIn: -10 }
    );

    const result = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `${ACCESS_COOKIE}=${expired}`)
      .expect(401);

    assert.ok(result.body.message);
  });

  test('a refresh token cannot be used as an access token', async () => {
    const response = await register(newAccount()).expect(201);
    const refresh = cookiesFrom(response)[REFRESH_COOKIE].value;

    await request(app)
      .get('/api/auth/me')
      .set('Cookie', `${ACCESS_COOKIE}=${refresh}`)
      .expect(401);
  });
});

describe('refresh rotation', () => {
  test('rotates the refresh token and issues a working access token', async () => {
    const account = newAccount();
    const registered = await register(account).expect(201);
    const original = refreshPair(registered);

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', original)
      .expect(200);

    assert.ok(refreshed.body.data.user.email);
    const rotated = cookiesFrom(refreshed)[REFRESH_COOKIE];
    assert.ok(rotated);
    assert.notEqual(rotated.value, cookiesFrom(registered)[REFRESH_COOKIE].value);

    await request(app).get('/api/auth/me').set('Cookie', accessPair(refreshed)).expect(200);
  });

  test('replaying a rotated token revokes the whole family', async () => {
    const registered = await register(newAccount()).expect(201);
    const original = refreshPair(registered);

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', original)
      .expect(200);
    const current = refreshPair(refreshed);

    const replay = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', original)
      .expect(401);
    assert.equal(replay.body.code, 'SESSION_REVOKED');

    // The legitimate token is revoked too, so the theft cannot be ignored.
    await request(app).post('/api/auth/refresh').set('Cookie', current).expect(401);
  });

  test('a missing or forged refresh token is rejected', async () => {
    await request(app).post('/api/auth/refresh').expect(401);

    await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE}=completely-made-up-token`)
      .expect(401);
  });
});

describe('logout and revocation', () => {
  test('logout revokes the session so the refresh token cannot be reused', async () => {
    const registered = await register(newAccount()).expect(201);
    const refresh = refreshPair(registered);

    const out = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `${accessPair(registered)}; ${refresh}`)
      .expect(204);

    // Both cookies are cleared by the response.
    const cleared = cookiesFrom(out);
    assert.equal(cleared[ACCESS_COOKIE]?.value, '');
    assert.equal(cleared[REFRESH_COOKIE]?.value, '');

    await request(app).post('/api/auth/refresh').set('Cookie', refresh).expect(401);
  });

  test('logout-all kills every session for the account', async () => {
    const account = newAccount();
    await register(account).expect(201);

    const second = await login(account.email, account.password).expect(200);
    const secondRefresh = refreshPair(second);

    const third = await login(account.email, account.password).expect(200);
    const thirdRefresh = refreshPair(third);

    assert.equal(await Session.countDocuments({ user: idOf(third), revokedAt: null }), 3);

    await request(app)
      .post('/api/auth/logout-all')
      .set('Cookie', accessPair(third))
      .expect(204);

    await request(app).post('/api/auth/refresh').set('Cookie', secondRefresh).expect(401);
    await request(app).post('/api/auth/refresh').set('Cookie', thirdRefresh).expect(401);

    assert.equal(await Session.countDocuments({ user: idOf(third), revokedAt: null }), 0);
  });
});

describe('role-based access control', () => {
  test('unauthenticated requests are rejected by protected routes', async () => {
    await request(app).get('/api/admin/users').expect(401);
    await request(app).get('/api/host/dashboard').expect(401);
    await request(app).get('/api/bookings').expect(401);
  });

  test('a customer cannot use host or admin endpoints', async () => {
    const account = newAccount();
    const registered = await register(account).expect(201);
    const pair = accessPair(registered);

    await request(app).get('/api/host/dashboard').set('Cookie', pair).expect(403);
    await request(app).get('/api/admin/users').set('Cookie', pair).expect(403);
    await request(app).post('/api/host/facilities').set('Cookie', pair).send({}).expect(403);
  });

  test('a host cannot read another host’s facility', async () => {
    const ownerA = newAccount({ role: 'host', username: 'owner_a_1' });
    const ownerB = newAccount({ role: 'host', username: 'owner_b_1' });
    const a = await register(ownerA).expect(201);
    const b = await register(ownerB).expect(201);

    const facility = await Facility.create({
      host: idOf(a),
      name: 'Host A Arena',
      slug: 'host-a-arena',
    });

    await request(app)
      .get(`/api/host/facilities/${facility._id}`)
      .set('Cookie', accessPair(a))
      .expect(200);

    // Ownership failures return 404 so ids cannot be probed.
    await request(app)
      .get(`/api/host/facilities/${facility._id}`)
      .set('Cookie', accessPair(b))
      .expect(404);
  });

  test('a legacy owner account signs in and uses host endpoints', async () => {
    const account = newAccount();
    const registered = await register(account).expect(201);
    const userId = idOf(registered);

    // Simulate a row written before the owner→host migration. The API must keep
    // the account usable and expose the current role without waiting for the
    // migration script to run.
    await User.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(userId) },
      { $set: { role: 'owner' } }
    );

    const signedIn = await login(account.email, account.password).expect(200);
    assert.equal(signedIn.body.data.user.role, 'host');

    const pair = accessPair(signedIn);
    await request(app).get('/api/host/dashboard').set('Cookie', pair).expect(200);
    // The deprecated namespace still resolves to the same host-only router.
    await request(app).get('/api/owner/dashboard').set('Cookie', pair).expect(200);
  });

  test('the role in the token cannot be escalated by the client', async () => {
    const registered = await register(newAccount()).expect(201);
    const userId = idOf(registered);

    const signedForAdmin = jwt.sign(
      { sub: userId, userId, role: 'admin', type: 'access' },
      env.jwtSecret,
      { expiresIn: 300 }
    );

    // The middleware re-reads the user, so a hand-signed admin claim is ignored.
    const response = await request(app)
      .get('/api/admin/users')
      .set('Cookie', `${ACCESS_COOKIE}=${signedForAdmin}`);

    assert.equal(response.status, 403, 'role must come from the database, not the token');
  });
});

describe('csrf protection', () => {
  test('state-changing requests from an unknown origin are blocked', async () => {
    const account = newAccount();
    const response = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: account.email, password: account.password })
      .expect(403);

    assert.equal(response.body.code, 'CSRF_BLOCKED');
  });
});
