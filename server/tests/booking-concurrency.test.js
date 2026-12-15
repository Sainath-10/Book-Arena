/**
 * Booking concurrency tests.
 *
 * The important claim in this project is that two people cannot reserve the same
 * court at the same time. That claim is only worth something if it is tested
 * with requests that are actually in flight together, so every race below is a
 * single `Promise.all` over in-flight HTTP requests against a real (in-memory)
 * MongoDB with the real unique index in place.
 *
 * What is being proven: the database index `uniq_active_booking_slot` on
 * { court, occupancyKeys } is the final authority, not the availability read the
 * UI performed a moment earlier.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

import Booking from '../src/models/Booking.js';
import Court from '../src/models/Court.js';
import Facility from '../src/models/Facility.js';
import Review from '../src/models/Review.js';
import User from '../src/models/User.js';
import {
  addDaysToDateString,
  getIstDateString,
  parseIstDateTime,
} from '../src/utils/slotTime.js';

const CONCURRENT_REQUESTS = 40;

let app;
let memoryServer;
let agent;
let hostId;

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'bookarena-concurrency-secret';
  process.env.CLIENT_URL = 'http://localhost:5173';

  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());

  // init() is what actually creates the indexes. Without it the uniqueness
  // guarantee would not exist and every test below would be meaningless.
  await Promise.all([
    User.init(),
    Facility.init(),
    Court.init(),
    Booking.init(),
    Review.init(),
  ]);

  const appModule = await import('../src/app.js');
  app = appModule.default;

  const host = await User.create({
    name: 'Race Host',
    username: 'raceowner',
    normalizedUsername: 'raceowner',
    email: 'race-host@test.dev',
    phone: '9876500099',
    password: 'Host@12345',
    role: 'host',
  });
  hostId = host._id;

  await User.create({
    name: 'Race Customer',
    username: 'racecustomer',
    normalizedUsername: 'racecustomer',
    email: 'race-customer@test.dev',
    phone: '9876500098',
    password: 'Customer@12345',
    role: 'customer',
  });

  agent = request.agent(app);
  await agent
    .post('/api/auth/login')
    .send({ email: 'race-customer@test.dev', password: 'Customer@12345' })
    .expect(200);
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

/** A fresh approved facility and one court, so tests never share a calendar. */
async function makeCourt(label) {
  const facility = await Facility.create({
    host: hostId,
    name: `${label} Arena`,
    slug: `${label}-arena`,
    description: 'Facility created by the booking concurrency tests.',
    address: { line1: '1 Race Road', area: 'Test Area', city: 'Hyderabad' },
    openDays: [0, 1, 2, 3, 4, 5, 6],
    openingTime: '06:00',
    closingTime: '23:00',
    status: 'approved',
  });

  const court = await Court.create({
    facility: facility._id,
    name: 'Court 1',
    sport: 'badminton',
    pricePerSlotPaise: 45000,
    slotDurationMinutes: 60,
  });

  return { facility, court };
}

const bookingDate = () => addDaysToDateString(getIstDateString(), 3);

function slotStart(date, time) {
  return parseIstDateTime(date, time).toISOString();
}

function book(court, time, slotCount = 1, date = bookingDate()) {
  return agent.post('/api/bookings').send({
    courtId: String(court._id),
    startAt: slotStart(date, time),
    slotCount,
  });
}

const activeBookingQuery = (court) => ({
  court: court._id,
  status: { $in: ['pending', 'confirmed'] },
});

test(`${CONCURRENT_REQUESTS} simultaneous requests for the same slot produce exactly one booking`, async () => {
  const { court } = await makeCourt('simultaneous');
  const date = bookingDate();

  // Every request is sent before any of them is awaited, so they are genuinely
  // in flight at the same time rather than queued one after another.
  const responses = await Promise.all(
    Array.from({ length: CONCURRENT_REQUESTS }, () => book(court, '10:00', 1, date))
  );

  const winners = responses.filter((response) => response.status === 201);
  const conflicts = responses.filter((response) => response.status === 409);

  assert.equal(
    winners.length,
    1,
    `expected exactly one booking, got ${winners.length} (statuses: ${responses
      .map((response) => response.status)
      .join(',')})`
  );
  assert.equal(conflicts.length, CONCURRENT_REQUESTS - 1);
  conflicts.forEach((response) => assert.equal(response.body.code, 'SLOT_UNAVAILABLE'));

  // The database, not the response codes, is the final word.
  const active = await Booking.countDocuments(activeBookingQuery(court));
  assert.equal(active, 1);

  const docs = await Booking.find(activeBookingQuery(court)).lean();
  assert.equal(docs[0].occupancyKeys.length, 2, 'one hour is two 30-minute cells');
});

test('overlapping ranges are rejected while adjacent ranges are allowed', async () => {
  const { court } = await makeCourt('overlap');
  const date = bookingDate();

  // 10:00–12:00 (two one-hour slots).
  const first = await book(court, '10:00', 2, date);
  assert.equal(first.status, 201);

  // Starts inside the existing booking: every key it needs is already taken.
  const overlapping = await book(court, '11:00', 1, date);
  assert.equal(overlapping.status, 409);
  assert.equal(overlapping.body.code, 'SLOT_UNAVAILABLE');

  // Begins exactly when the first booking ends: no shared cell, so it fits.
  const adjacent = await book(court, '12:00', 1, date);
  assert.equal(adjacent.status, 201);
});

test('the same time on a different court is a different reservation', async () => {
  const { facility, court: courtOne } = await makeCourt('twocourts');
  const date = bookingDate();

  const courtTwo = await Court.create({
    facility: facility._id,
    name: 'Court 2',
    sport: 'badminton',
    pricePerSlotPaise: 45000,
    slotDurationMinutes: 60,
  });

  const a = await book(courtOne, '09:00', 1, date);
  const b = await book(courtTwo, '09:00', 1, date);

  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
});

test('an expired hold releases its slot', async () => {
  const { court } = await makeCourt('expiry');
  const date = bookingDate();

  const first = await book(court, '14:00', 1, date);
  assert.equal(first.status, 201);

  // Simulate the 5-minute hold running out without waiting 5 minutes.
  await Booking.updateOne(
    { _id: first.body.data.booking._id },
    { $set: { expiresAt: new Date(Date.now() - 1000) } }
  );

  const second = await book(court, '14:00', 1, date);
  assert.equal(second.status, 201);

  const stale = await Booking.findById(first.body.data.booking._id).lean();
  assert.equal(stale.status, 'expired');
  assert.equal(await Booking.countDocuments(activeBookingQuery(court)), 1);
});

test('cancelling a booking releases the slot for the next customer', async () => {
  const { court } = await makeCourt('cancelled');
  const date = bookingDate();

  const first = await book(court, '16:00', 1, date);
  assert.equal(first.status, 201);

  await agent
    .post(`/api/bookings/${first.body.data.booking._id}/cancel`)
    .send({ reason: 'Plans changed' })
    .expect(200);

  const second = await book(court, '16:00', 1, date);
  assert.equal(second.status, 201);

  const cancelled = await Booking.findById(first.body.data.booking._id).lean();
  assert.equal(cancelled.status, 'cancelled');
});

test('a confirmed booking keeps its slot', async () => {
  const { court } = await makeCourt('confirmed');
  const date = bookingDate();

  const first = await book(court, '18:00', 1, date);
  assert.equal(first.status, 201);

  await agent.post(`/api/bookings/${first.body.data.booking._id}/confirm`).expect(200);

  const second = await book(court, '18:00', 1, date);
  assert.equal(second.status, 409);
  assert.equal(second.body.code, 'SLOT_UNAVAILABLE');
});

test('simultaneous confirmations of one hold cannot confirm it twice', async () => {
  const { court } = await makeCourt('confirmrace');
  const date = bookingDate();

  const created = await book(court, '20:00', 1, date);
  assert.equal(created.status, 201);
  const bookingId = created.body.data.booking._id;

  const responses = await Promise.all(
    Array.from({ length: 10 }, () => agent.post(`/api/bookings/${bookingId}/confirm`))
  );

  // Confirming an already-confirmed booking is idempotent, so a 200 is fine;
  // a 500 or a second confirmed document is not.
  const serverErrors = responses.filter((response) => response.status >= 500);
  assert.equal(serverErrors.length, 0);

  const statuses = responses.map((response) => response.status);
  assert.ok(statuses.includes(200), `expected at least one success, got ${statuses}`);

  const stored = await Booking.findById(bookingId).lean();
  assert.equal(stored.status, 'confirmed');
  assert.equal(stored.expiresAt, null);
});

test('simultaneous cancellations release the slot exactly once', async () => {
  const { court } = await makeCourt('cancelrace');
  const date = bookingDate();

  const created = await book(court, '21:00', 1, date);
  assert.equal(created.status, 201);
  const bookingId = created.body.data.booking._id;

  const responses = await Promise.all(
    Array.from({ length: 10 }, () =>
      agent.post(`/api/bookings/${bookingId}/cancel`).send({ reason: 'Double click' })
    )
  );

  const successes = responses.filter((response) => response.status === 200);
  const rejected = responses.filter((response) => response.status === 409);

  assert.equal(successes.length, 1, 'exactly one request may claim the cancellation');
  assert.equal(rejected.length, 9);

  const stored = await Booking.findById(bookingId).lean();
  assert.equal(stored.status, 'cancelled');
  assert.equal(await Booking.countDocuments(activeBookingQuery(court)), 0);
});
