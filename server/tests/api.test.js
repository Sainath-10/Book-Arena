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
  generateOccupancyKeys,
  getIstDateString,
} from '../src/utils/slotTime.js';

let app;
let memoryServer;
let adminUser;
let customerAgent;
let hostAgent;
let secondHostAgent;
let facilityId;
let courtId;
let slug;
let bookingId;
let availableSlot;

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'bookarena-test-secret';
  process.env.CLIENT_URL = 'http://localhost:5173';

  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());

  await Promise.all([
    User.init(),
    Facility.init(),
    Court.init(),
    Booking.init(),
    Review.init(),
  ]);

  const appModule = await import('../src/app.js');
  app = appModule.default;

  adminUser = await User.create({
    name: 'Test Admin',
    email: 'admin@test.dev',
    password: 'Admin@12345',
    role: 'admin',
  });

  customerAgent = request.agent(app);
  hostAgent = request.agent(app);
  secondHostAgent = request.agent(app);
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

test('health endpoint responds', async () => {
  const response = await request(app).get('/api/health').expect(200);
  assert.equal(response.body.status, 'ok');
});

test('customer can register and restore a session', async () => {
  const response = await customerAgent
    .post('/api/auth/register')
    .send({
      name: 'Test Customer',
      username: 'testcustomer',
      email: 'customer@test.dev',
      phone: '9876543210',
      password: 'Password123',
      role: 'customer',
    })
    .expect(201);

  assert.equal(response.body.data.user.role, 'customer');
  assert.equal(response.body.data.user.password, undefined);

  const me = await customerAgent.get('/api/auth/me').expect(200);
  assert.equal(me.body.data.user.email, 'customer@test.dev');
});

test('registration requires a username and phone and rejects duplicates', async () => {
  const missing = await request(app)
    .post('/api/auth/register')
    .send({ name: 'No Username', email: 'nouser@test.dev', password: 'Password123' })
    .expect(400);
  assert.equal(missing.body.code, 'VALIDATION_ERROR');
  assert.ok(missing.body.errors.username);
  assert.ok(missing.body.errors.phone);

  const badPhone = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Bad Phone',
      username: 'badphone',
      email: 'badphone@test.dev',
      phone: '12345',
      password: 'Password123',
    })
    .expect(400);
  assert.ok(badPhone.body.errors.phone);

  // Case-only duplicates are the same username.
  const duplicate = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Duplicate User',
      username: 'TestCustomer',
      email: 'duplicate@test.dev',
      phone: '9876543215',
      password: 'Password123',
    })
    .expect(409);
  assert.equal(duplicate.body.code, 'USERNAME_EXISTS');
});

test('logout clears the session cookie', async () => {
  const agent = request.agent(app);

  await agent
    .post('/api/auth/login')
    .send({ email: 'customer@test.dev', password: 'Password123' })
    .expect(200);

  await agent.get('/api/auth/me').expect(200);
  await agent.post('/api/auth/logout').expect(204);
  await agent.get('/api/auth/me').expect(401);
});

test('cross-site state-changing requests are rejected', async () => {
  const blocked = await request(app)
    .post('/api/auth/login')
    .set('Origin', 'https://evil.example')
    .send({ email: 'customer@test.dev', password: 'Password123' })
    .expect(403);
  assert.equal(blocked.body.code, 'CSRF_BLOCKED');

  await request(app)
    .post('/api/auth/login')
    .set('Origin', 'http://localhost:5173')
    .send({ email: 'customer@test.dev', password: 'Password123' })
    .expect(200);
});

test('registration rejects the admin role', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Fake Admin',
      username: 'fakeadmin',
      email: 'fakeadmin@test.dev',
      phone: '9876543211',
      password: 'Password123',
      role: 'admin',
    })
    .expect(400);

  assert.equal(response.body.code, 'VALIDATION_ERROR');
});

test('host can create, add a court and submit a facility', async () => {
  await hostAgent
    .post('/api/auth/register')
    .send({
      name: 'Test Host',
      username: 'testowner',
      email: 'host@test.dev',
      phone: '9876543212',
      password: 'Password123',
      role: 'host',
    })
    .expect(201);

  const facilityResponse = await hostAgent
    .post('/api/host/facilities')
    .send({
      name: 'Test Turf Arena',
      description:
        'A well-lit football turf used by the automated test suite and local demo runs.',
      address: {
        line1: 'Plot 1, Test Road',
        area: 'Gachibowli',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500032',
      },
      phone: '9876543210',
      location: { type: 'Point', coordinates: [78.3489, 17.4401] },
      openingTime: '06:00',
      closingTime: '23:00',
      openDays: [0, 1, 2, 3, 4, 5, 6],
      amenities: ['parking', 'floodlights'],
      images: [{ url: 'https://example.com/turf.jpg', publicId: 'test/turf' }],
    })
    .expect(201);

  facilityId = facilityResponse.body.data.facility._id;

  const courtResponse = await hostAgent
    .post(`/api/host/facilities/${facilityId}/courts`)
    .send({
      name: 'Test Court',
      sport: 'football',
      environment: 'outdoor',
      surface: 'Artificial grass',
      capacity: 10,
      pricePerSlotPaise: 100000,
      slotDurationMinutes: 60,
    })
    .expect(201);

  courtId = courtResponse.body.data.court._id;

  assert.equal(facilityResponse.body.data.facility.status, 'pending');

  const shortDescription = await hostAgent
    .patch(`/api/host/facilities/${facilityId}`)
    .send({ description: 'Too short' })
    .expect(400);
  assert.equal(shortDescription.body.code, 'VALIDATION_ERROR');
  assert.ok(shortDescription.body.errors.description);

  // A rejected facility can be edited and resubmitted without adding courts.
  await Facility.updateOne({ _id: facilityId }, { status: 'rejected' });

  const submit = await hostAgent
    .post(`/api/host/facilities/${facilityId}/submit`)
    .expect(200);
  assert.equal(submit.body.data.facility.status, 'pending');
});

test('admin can log in and approve the facility', async () => {
  const adminAgent = request.agent(app);
  await adminAgent
    .post('/api/auth/login')
    .send({ email: 'admin@test.dev', password: 'Admin@12345' })
    .expect(200);

  const approve = await adminAgent
    .post(`/api/admin/facilities/${facilityId}/approve`)
    .expect(200);
  assert.equal(approve.body.data.facility.status, 'approved');

  const list = await request(app).get('/api/facilities').expect(200);
  assert.equal(list.body.data.length, 1);
  slug = list.body.data[0].slug;

  const detail = await request(app).get(`/api/facilities/${slug}`).expect(200);
  assert.equal(detail.body.data.facility.courts.length, 1);
  courtId = detail.body.data.facility.courts[0]._id;
});

test('role based access control is enforced on the backend', async () => {
  await customerAgent.get('/api/host/dashboard').expect(403);
  await customerAgent.get('/api/admin/dashboard').expect(403);

  await customerAgent
    .post('/api/host/facilities')
    .send({ name: 'Should not exist' })
    .expect(403);

  await hostAgent.get('/api/host/dashboard').expect(200);
  await hostAgent.get('/api/admin/dashboard').expect(403);

  await hostAgent
    .patch(`/api/admin/users/${adminUser._id}/status`)
    .send({ isActive: false })
    .expect(403);

  const adminAgent = request.agent(app);
  await adminAgent
    .post('/api/auth/login')
    .send({ email: 'admin@test.dev', password: 'Admin@12345' })
    .expect(200);

  await adminAgent.get('/api/admin/dashboard').expect(200);
});

test('discovery filters by sport, city and price', async () => {
  const response = await request(app)
    .get('/api/facilities')
    .query({
      sport: 'football',
      city: 'Hyderabad',
      maxPrice: 2000,
      minRating: 0,
    })
    .expect(200);

  assert.ok(response.body.data.length >= 1);
  assert.ok(
    response.body.data.every((facility) => facility.sports.includes('football'))
  );
  assert.ok(
    response.body.data.every(
      (facility) => facility.startingPricePaise <= 2000 * 100
    )
  );
  assert.equal(response.body.data[0].distanceKm, null);
});

test('discovery returns Haversine distances and sorts nearest first', async () => {
  const atFacility = await request(app)
    .get('/api/facilities')
    .query({ lat: 17.4401, lng: 78.3489, sort: 'nearest' })
    .expect(200);

  assert.ok(atFacility.body.data.length >= 1);
  assert.equal(atFacility.body.data[0].distanceKm, 0);
  assert.ok(
    atFacility.body.data.every((facility) =>
      Number.isFinite(facility.distanceKm)
    )
  );

  const fromCity = await request(app)
    .get('/api/facilities')
    .query({ lat: 17.385, lng: 78.4867 })
    .expect(200);

  const match = fromCity.body.data.find(
    (facility) => String(facility.id) === String(facilityId)
  );
  assert.ok(match.distanceKm > 10 && match.distanceKm < 25);
});

test('location discovery enforces the 80 km radius and ignores unknown coordinates', async () => {
  const original = await Facility.findById(facilityId).lean();
  const origin = { lat: 17.4401, lng: 78.3489 };

  // ~69 km east of the origin: inside the discovery radius.
  await Facility.updateOne(
    { _id: facilityId },
    { 'location.coordinates': [79.0, 17.4401] }
  );
  const near = await request(app).get('/api/facilities').query(origin).expect(200);
  assert.equal(near.body.data.length, 1);
  assert.ok(near.body.data[0].distanceKm > 55 && near.body.data[0].distanceKm < 80);

  // Mumbai is far outside the radius.
  await Facility.updateOne(
    { _id: facilityId },
    { 'location.coordinates': [72.8777, 19.076] }
  );
  const far = await request(app).get('/api/facilities').query(origin).expect(200);
  assert.equal(far.body.data.length, 0);
  assert.equal(far.body.pagination.total, 0);

  // Unknown coordinates are excluded from location-based discovery entirely.
  await Facility.updateOne({ _id: facilityId }, { $unset: { location: '' } });
  const missing = await request(app).get('/api/facilities').query(origin).expect(200);
  assert.equal(missing.body.data.length, 0);

  await Facility.updateOne({ _id: facilityId }, { location: original.location });
});

test('discovery rejects invalid or partial coordinates', async () => {
  await request(app)
    .get('/api/facilities')
    .query({ lat: 'not-a-number', lng: 78.3489 })
    .expect(400);

  const partial = await request(app)
    .get('/api/facilities')
    .query({ lat: 17.4401 })
    .expect(400);

  assert.equal(partial.body.code, 'VALIDATION_ERROR');
});

test('availability returns valid slots', async () => {
  const date = addDaysToDateString(getIstDateString(), 1);
  const response = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);

  assert.equal(response.body.data.courts.length, 1);
  availableSlot = response.body.data.courts[0].slots.find(
    (slot) => slot.state === 'available'
  );
  assert.ok(availableSlot, 'expected at least one available slot');
});

test('customer can book consecutive slots as one booking', async () => {
  const date = addDaysToDateString(getIstDateString(), 1);
  const response = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);

  const court = response.body.data.courts[0];
  const openSlots = court.slots.filter((slot) => slot.state === 'available');
  assert.ok(openSlots.length >= 4, 'expected several free slots');

  // Leave the first slot free for the single-slot tests that follow.
  const run = openSlots.slice(1, 4);
  const bookingResponse = await customerAgent
    .post('/api/bookings')
    .send({ courtId, startAt: run[0].startAt, slotCount: 3 })
    .expect(201);

  const booking = bookingResponse.body.data.booking;
  assert.equal(booking.durationMinutes, 3 * court.slotDurationMinutes);
  assert.equal(
    booking.pricePaise,
    run.reduce((total, slot) => total + slot.pricePaise, 0)
  );
  assert.equal(new Date(booking.endAt).getTime(), new Date(run[2].endAt).getTime());
});

test('a booking that overlaps a multi-slot range is rejected', async () => {
  const date = addDaysToDateString(getIstDateString(), 1);
  const response = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);

  const court = response.body.data.courts[0];
  const takenSlot = court.slots.find((slot) => slot.state !== 'available');
  assert.ok(takenSlot, 'expected the multi-slot range to be marked unavailable');

  await customerAgent
    .post('/api/bookings')
    .send({ courtId, startAt: takenSlot.startAt })
    .expect(409);
});

test('slotCount outside the allowed range is rejected', async () => {
  await customerAgent
    .post('/api/bookings')
    .send({ courtId, startAt: availableSlot.startAt, slotCount: 0 })
    .expect(400);
});

test('customer can create a pending booking', async () => {
  const response = await customerAgent
    .post('/api/bookings')
    .send({ courtId, startAt: availableSlot.startAt })
    .expect(201);

  bookingId = response.body.data.booking._id;
  assert.equal(response.body.data.booking.status, 'pending');
  assert.match(response.body.data.booking.bookingCode, /^BK-[A-Z0-9]{6}$/);

  const holdRemaining =
    new Date(response.body.data.booking.expiresAt).getTime() - Date.now();
  assert.ok(
    holdRemaining > 4.5 * 60 * 1000 && holdRemaining <= 5 * 60 * 1000 + 5000,
    `expected a 5-minute hold, got ${holdRemaining}ms`
  );
});

test('duplicate booking for the same slot returns 409', async () => {
  const response = await customerAgent
    .post('/api/bookings')
    .send({ courtId, startAt: availableSlot.startAt })
    .expect(409);

  assert.equal(response.body.code, 'SLOT_UNAVAILABLE');
});

test('the occupancy index rejects overlapping intervals directly', async () => {
  const base = new Date(availableSlot.startAt);
  const overlappingStart = new Date(base.getTime() + 30 * 60 * 1000);
  const overlappingEnd = new Date(overlappingStart.getTime() + 60 * 60 * 1000);
  const customer = await User.findOne({ email: 'customer@test.dev' });

  await assert.rejects(
    () =>
      Booking.create({
        bookingCode: 'BK-OVER01',
        customer: customer._id,
        facility: facilityId,
        court: courtId,
        facilityName: 'Test Turf Arena',
        courtName: 'Test Court',
        sport: 'football',
        startAt: overlappingStart,
        endAt: overlappingEnd,
        durationMinutes: 60,
        pricePaise: 100000,
        currency: 'INR',
        status: 'pending',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        occupancyKeys: generateOccupancyKeys(overlappingStart, overlappingEnd),
      }),
    (error) => error.code === 11000
  );
});

test('customer can cancel an unpaid pending booking and release the slot', async () => {
  const date = addDaysToDateString(getIstDateString(), 3);
  const availability = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);

  const slot = availability.body.data.courts[0].slots.find(
    (candidate) => candidate.state === 'available'
  );
  assert.ok(slot, 'expected an available slot for the cancellation test');

  const created = await customerAgent
    .post('/api/bookings')
    .send({ courtId, startAt: slot.startAt })
    .expect(201);

  const cancelled = await customerAgent
    .post(`/api/bookings/${created.body.data.booking._id}/cancel`)
    .send({ reason: 'Automated cancellation test' })
    .expect(200);

  assert.equal(cancelled.body.data.booking.status, 'cancelled');
  assert.equal(cancelled.body.data.refundAmountPaise, 0);

  const refreshed = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);

  const released = refreshed.body.data.courts[0].slots.find(
    (candidate) => candidate.startAt === slot.startAt
  );
  assert.equal(released.state, 'available');
});

test('pending booking expiry releases the slot', async () => {
  await Booking.findByIdAndUpdate(bookingId, {
    expiresAt: new Date(Date.now() - 1000),
  });

  const date = addDaysToDateString(getIstDateString(), 1);
  const response = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);

  const released = response.body.data.courts[0].slots.find(
    (slot) => slot.startAt === availableSlot.startAt
  );
  assert.equal(released.state, 'available');

  const expiredConfirm = await customerAgent
    .post(`/api/bookings/${bookingId}/confirm`)
    .expect(410);
  assert.equal(expiredConfirm.body.code, 'INVALID_STATE');
});

test('host cannot access another host facility', async () => {
  await secondHostAgent
    .post('/api/auth/register')
    .send({
      name: 'Second Host',
      username: 'secondowner',
      email: 'owner2@test.dev',
      phone: '9876543213',
      password: 'Password123',
      role: 'host',
    })
    .expect(201);

  await secondHostAgent
    .get(`/api/host/facilities/${facilityId}`)
    .expect(404);
});

test('review is gated by a past confirmed booking and updates the rating', async () => {
  const customer = await User.findOne({ email: 'customer@test.dev' });
  const facility = await Facility.findById(facilityId);
  const court = await Court.findById(courtId);
  const pastStart = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const pastEnd = new Date(pastStart.getTime() + 60 * 60 * 1000);

  const pastBooking = await Booking.create({
    bookingCode: 'BK-PAST01',
    customer: customer._id,
    facility: facility._id,
    court: court._id,
    facilityName: facility.name,
    courtName: court.name,
    sport: court.sport,
    startAt: pastStart,
    endAt: pastEnd,
    durationMinutes: 60,
    pricePaise: court.pricePerSlotPaise,
    currency: 'INR',
    status: 'confirmed',
    expiresAt: null,
    occupancyKeys: generateOccupancyKeys(pastStart, pastEnd),
  });

  await customerAgent
    .post('/api/reviews')
    .send({
      bookingId: pastBooking._id,
      rating: 5,
      comment: 'Great venue and a very smooth booking experience.',
    })
    .expect(201);

  const duplicate = await customerAgent
    .post('/api/reviews')
    .send({
      bookingId: pastBooking._id,
      rating: 4,
      comment: 'Trying to review the same booking twice should fail.',
    })
    .expect(409);
  assert.equal(duplicate.body.code, 'REVIEW_EXISTS');

  const facilityResponse = await request(app)
    .get(`/api/facilities/${slug}`)
    .expect(200);
  assert.equal(facilityResponse.body.data.facility.reviewCount, 1);
  assert.equal(facilityResponse.body.data.facility.ratingAverage, 5);

  const futureBooking = await Booking.findById(bookingId);
  await customerAgent
    .post('/api/reviews')
    .send({
      bookingId: futureBooking._id,
      rating: 5,
      comment: 'This should not be allowed before the booking has ended.',
    })
    .expect(422);
});

test('facility creation requires a confirmed map location', async () => {
  const missing = await hostAgent
    .post('/api/host/facilities')
    .send({ name: 'No Pin Arena', address: { city: 'Hyderabad', area: 'Gachibowli' } })
    .expect(400);

  assert.equal(missing.body.code, 'VALIDATION_ERROR');
  assert.match(missing.body.errors.location, /confirm the facility location/i);

  const invalid = await hostAgent
    .post('/api/host/facilities')
    .send({
      name: 'Bad Pin Arena',
      location: { type: 'Point', coordinates: [200, 17] },
    })
    .expect(400);
  assert.equal(invalid.body.code, 'VALIDATION_ERROR');

  const cleared = await hostAgent
    .patch(`/api/host/facilities/${facilityId}`)
    .send({ location: null })
    .expect(400);
  assert.match(cleared.body.errors.location, /confirm the facility location/i);

  // A confirmed pin is stored in GeoJSON order plus readable copies.
  const pinned = await hostAgent
    .post('/api/host/facilities')
    .send({
      name: 'Pinned Arena',
      description:
        'A complete description for the pinned-location regression test in the suite.',
      address: { line1: '42 Road', area: 'Gachibowli', city: 'Hyderabad' },
      location: { type: 'Point', coordinates: [78.3724, 17.4487] },
    })
    .expect(201);
  const saved = pinned.body.data.facility.location;
  assert.deepEqual(saved.coordinates, [78.3724, 17.4487]);
  assert.equal(saved.latitude, 17.4487);
  assert.equal(saved.longitude, 78.3724);
  assert.equal(saved.city, 'Hyderabad');
  assert.equal(saved.locality, 'Gachibowli');
  assert.match(saved.formattedAddress, /Gachibowli/);
});

test('a booking can be confirmed directly without any online payment', async () => {
  const date = addDaysToDateString(getIstDateString(), 5);
  const availability = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);

  const court = availability.body.data.courts[0];
  const freeSlots = court.slots.filter((slot) => slot.state === 'available');
  assert.ok(freeSlots.length >= 2, 'expected free slots for the direct booking test');

  const created = await customerAgent
    .post('/api/bookings')
    .send({ courtId, startAt: freeSlots[0].startAt, slotCount: 2 })
    .expect(201);

  const directBookingId = created.body.data.booking._id;
  assert.equal(created.body.data.booking.status, 'pending');

  const confirmed = await customerAgent
    .post(`/api/bookings/${directBookingId}/confirm`)
    .expect(200);

  assert.equal(confirmed.body.data.booking.status, 'confirmed');
  assert.equal(confirmed.body.data.booking.expiresAt, null);
  assert.equal(
    confirmed.body.data.booking.durationMinutes,
    created.body.data.booking.durationMinutes
  );

  // The slots are immediately unavailable for everyone else.
  const after = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);
  const taken = after.body.data.courts[0].slots.find(
    (slot) => slot.startAt === freeSlots[0].startAt
  );
  assert.notEqual(taken.state, 'available');

  const otherAgent = request.agent(app);
  await otherAgent
    .post('/api/auth/register')
    .send({
      name: 'Second Customer',
      username: `second_${Date.now()}`.slice(0, 20),
      email: `second-${Date.now()}@test.dev`,
      phone: '9876543214',
      password: 'Password123',
      role: 'customer',
    })
    .expect(201);

  await otherAgent
    .post('/api/bookings')
    .send({ courtId, startAt: freeSlots[0].startAt })
    .expect(409);

  // Confirming the same booking twice is idempotent, not a duplicate.
  await customerAgent
    .post(`/api/bookings/${directBookingId}/confirm`)
    .expect(200);

  // The 4% commission is snapshotted on the booking and carved out of the
  // host's share; the customer's amount is unchanged.
  const confirmedBooking = await customerAgent
    .get(`/api/bookings/${directBookingId}`)
    .expect(200);
  const confirmedPrice = confirmedBooking.body.data.booking.pricePaise;
  assert.equal(confirmedBooking.body.data.booking.commissionPercent, 4);
  assert.equal(
    confirmedBooking.body.data.booking.platformFeePaise,
    Math.round(confirmedPrice * 0.04)
  );
  assert.equal(
    confirmedBooking.body.data.booking.hostNetAmountPaise,
    confirmedPrice - Math.round(confirmedPrice * 0.04)
  );

  const cancelled = await customerAgent
    .post(`/api/bookings/${directBookingId}/cancel`)
    .send({ reason: 'Testing direct booking cancellation' })
    .expect(200);
  assert.equal(cancelled.body.data.booking.status, 'cancelled');
  assert.equal(cancelled.body.data.refundAmountPaise, 0);
});

test('admin can block a user and blocked users cannot log in', async () => {
  const adminAgent = request.agent(app);
  await adminAgent
    .post('/api/auth/login')
    .send({ email: 'admin@test.dev', password: 'Admin@12345' })
    .expect(200);

  const customer = await User.findOne({ email: 'customer@test.dev' });

  await adminAgent
    .patch(`/api/admin/users/${customer._id}/status`)
    .send({ isActive: false })
    .expect(200);

  const blockedLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'customer@test.dev', password: 'Password123' })
    .expect(403);

  assert.equal(blockedLogin.body.code, 'ACCOUNT_DISABLED');
});
