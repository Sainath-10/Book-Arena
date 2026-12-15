import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

import User from '../src/models/User.js';
import Facility from '../src/models/Facility.js';
import { roleQuery } from '../src/utils/constants.js';

let memoryServer;

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'bookarena-legacy-test-secret';

  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri('bookarena_legacy_test'));

  // The username retry loop relies on the unique indexes, so build them before
  // inserting raw legacy documents.
  await Promise.all([User.init(), Facility.init()]);
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

function legacyFacility(ownerId, overrides = {}) {
  return {
    owner: ownerId,
    name: 'Legacy Arena',
    slug: `legacy-arena-${ownerId}`,
    address: { area: 'Gachibowli', city: 'Hyderabad' },
    images: [],
    amenities: [],
    openDays: [0, 1, 2, 3, 4, 5, 6],
    status: 'approved',
    sports: [],
    startingPricePaise: 0,
    ratingAverage: 0,
    reviewCount: 0,
    ...overrides,
  };
}

test('stored owner roles are treated as hosts without a migration', async () => {
  const db = mongoose.connection.db;
  const userId = new mongoose.Types.ObjectId();

  await db.collection('users').insertOne({
    _id: userId,
    name: 'Legacy Owner',
    email: 'legacy-owner@bookarena.dev',
    password: '$2a$10$abcdefghijklmnopqrstuv',
    role: 'owner',
    isActive: true,
  });

  const stored = await db.collection('users').findOne({ _id: userId });
  assert.equal(stored.role, 'owner');

  const user = await User.findById(userId);
  assert.equal(user.role, 'host');
  assert.deepEqual(roleQuery('host'), { $in: ['host', 'owner'] });
});

test('facilities that only store owner remain owned and are rewritten on save', async () => {
  const db = mongoose.connection.db;
  const userId = new mongoose.Types.ObjectId();

  await db.collection('users').insertOne({
    _id: userId,
    name: 'Legacy Owner',
    email: 'legacy-owner-2@bookarena.dev',
    password: '$2a$10$abcdefghijklmnopqrstuv',
    role: 'owner',
    isActive: true,
  });

  const facilityId = new mongoose.Types.ObjectId();
  await db.collection('facilities').insertOne(legacyFacility(userId, { _id: facilityId }));

  const found = await Facility.findOne({
    _id: facilityId,
    ...Facility.ownedBy(userId),
  });

  assert.ok(found);
  assert.equal(String(found.host), String(userId));

  const canonical = Facility.toCanonical(found);
  assert.equal(String(canonical.host), String(userId));
  assert.equal('owner' in canonical, false);

  found.name = 'Legacy Arena Renamed';
  await found.save();

  const saved = await db.collection('facilities').findOne({ _id: facilityId });
  assert.equal(String(saved.host), String(userId));
  assert.equal(saved.owner, undefined);
});

test('legacy accounts get unique usernames and existing usernames are kept', async () => {
  const db = mongoose.connection.db;

  await db.collection('users').insertMany([
    {
      name: 'Same Name',
      email: 'same@bookarena.dev',
      password: '$2a$10$abcdefghijklmnopqrstuv',
      role: 'customer',
      isActive: true,
    },
    {
      name: 'Same Name',
      email: 'same@other.dev',
      password: '$2a$10$abcdefghijklmnopqrstuv',
      role: 'customer',
      isActive: true,
    },
    {
      name: 'Keep Me',
      email: 'keep@bookarena.dev',
      username: 'KeepMe',
      password: '$2a$10$abcdefghijklmnopqrstuv',
      role: 'customer',
      isActive: true,
    },
  ]);

  const first = await User.findOne({ email: 'same@bookarena.dev' });
  const second = await User.findOne({ email: 'same@other.dev' });
  const keep = await User.findOne({ email: 'keep@bookarena.dev' });

  await Promise.all([first.ensureUsername(), second.ensureUsername()]);

  const [firstAgain, secondAgain] = await Promise.all([
    User.findById(first._id),
    User.findById(second._id),
  ]);

  assert.ok(firstAgain.username);
  assert.ok(secondAgain.username);
  assert.notEqual(firstAgain.username, secondAgain.username);
  assert.equal(firstAgain.normalizedUsername, firstAgain.username.toLowerCase());
  assert.equal(secondAgain.normalizedUsername, secondAgain.username.toLowerCase());

  await keep.ensureUsername();
  const keepAgain = await User.findById(keep._id);
  assert.equal(keepAgain.username, 'KeepMe');
  assert.equal(keepAgain.normalizedUsername, 'keepme');
});
