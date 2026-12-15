import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { SPORTS } from '../src/utils/constants.js';

let memoryServer;
let uri;

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'bookarena-seed-test-secret';
  memoryServer = await MongoMemoryServer.create();
  uri = memoryServer.getUri('bookarena-seed');
  process.env.MONGODB_URI = uri;
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

async function readCounts() {
  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  const has = (name) => collections.some((collection) => collection.name === name);
  const count = async (name) =>
    has(name) ? db.collection(name).countDocuments() : 0;

  return {
    users: await count('users'),
    facilities: await count('facilities'),
    courts: await count('courts'),
    bookings: await count('bookings'),
    reviews: await count('reviews'),
  };
}

test('seed script creates the demo dataset', async () => {
  const { seed } = await import('../seed/seed.js');
  await seed();

  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const counts = await readCounts();
  const customers = await db.collection('users').countDocuments({ role: 'customer' });
  const hosts = await db.collection('users').countDocuments({ role: 'host' });

  assert.equal(counts.users, 6);
  assert.equal(customers, 3);
  assert.equal(hosts, 2);
  assert.equal(counts.facilities, 12);
  assert.ok(counts.courts >= 29, `expected at least 29 courts, found ${counts.courts}`);
  assert.equal(counts.bookings, 13);
  assert.equal(counts.reviews, 6);

  const pending = await db
    .collection('facilities')
    .countDocuments({ status: 'pending' });
  const approved = await db
    .collection('facilities')
    .countDocuments({ status: 'approved' });

  assert.equal(pending, 2);
  assert.equal(approved, 10);

  const facilityDocs = await db.collection('facilities').find({}).toArray();
  const courtDocs = await db.collection('courts').find({}).toArray();
  const userDocs = await db.collection('users').find({}).toArray();
  const bookingDocs = await db.collection('bookings').find({}).toArray();

  const hostIds = new Set(
    userDocs.filter((user) => user.role === 'host').map((user) => String(user._id))
  );
  const approvedIds = new Set(
    facilityDocs
      .filter((facility) => facility.status === 'approved')
      .map((facility) => String(facility._id))
  );

  for (const facility of facilityDocs) {
    assert.ok(facility.host, `${facility.name} needs a host reference`);
    assert.ok(
      hostIds.has(String(facility.host)),
      `${facility.name} must belong to a seeded host`
    );
    assert.ok(facility.images?.length > 0, `${facility.name} needs an image`);
    assert.equal(facility.location?.coordinates?.length, 2, `${facility.name} coordinates`);
  }

  for (const sport of SPORTS) {
    assert.ok(
      courtDocs.some(
        (court) => court.sport === sport && approvedIds.has(String(court.facility))
      ),
      `no approved facility has a ${sport} court`
    );
  }

  const coordinateKeys = new Set(
    facilityDocs.map((facility) =>
      (facility.location?.coordinates || []).map((value) => value.toFixed(4)).join(',')
    )
  );
  assert.equal(coordinateKeys.size, facilityDocs.length, 'facility coordinates must be distinct');

  for (const court of courtDocs) {
    assert.ok(court.pricePerSlotPaise > 0, `${court.name} price must be positive`);
    assert.ok(court.pricePerSlotPaise <= 2000000, `${court.name} price must be capped`);
  }

  for (const booking of bookingDocs) {
    assert.ok(
      ['pending', 'confirmed', 'cancelled', 'expired'].includes(booking.status),
      `${booking.bookingCode} status`
    );
    if (booking.status === 'confirmed' || booking.status === 'cancelled') {
      assert.equal(booking.expiresAt, null, `${booking.bookingCode} has no hold`);
    }
    if (booking.status === 'pending') {
      assert.ok(booking.expiresAt, `${booking.bookingCode} keeps a hold expiry`);
    }
  }

  const demoAdmin = userDocs.find((user) => user.email === 'admin@bookarena.dev');
  assert.ok(demoAdmin);
  assert.equal(demoAdmin.role, 'admin');

  // Every demo account must satisfy the current user schema, otherwise the
  // dashboard shows the "finish your profile" prompt to a seeded login.
  for (const user of userDocs) {
    assert.match(user.username || '', /^[a-zA-Z0-9_]{3,20}$/, `${user.email} username`);
    assert.equal(
      user.normalizedUsername,
      String(user.username).toLowerCase(),
      `${user.email} normalizedUsername`
    );
    assert.match(user.phone || '', /^(?:\+91)?[6-9]\d{9}$/, `${user.email} phone`);
    // Demo passwords are hashed by the model, never stored in plaintext.
    assert.match(user.password, /^\$2[aby]\$/, `${user.email} hashed password`);
  }

  // Re-running the seed updates the same records instead of duplicating them.
  await mongoose.disconnect();
  await seed();
  await mongoose.connect(uri);

  const secondCounts = await readCounts();
  assert.deepEqual(secondCounts, counts, 'a second seed run must not duplicate records');

  const pendingAfter = await mongoose.connection.db
    .collection('bookings')
    .countDocuments({ status: 'pending' });
  assert.equal(pendingAfter, 1, 'exactly one demo booking holds a slot');
});
