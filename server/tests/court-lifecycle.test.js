import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

import Booking from '../src/models/Booking.js';
import Court from '../src/models/Court.js';
import Facility from '../src/models/Facility.js';
import User from '../src/models/User.js';
import { addDaysToDateString, getIstDateString } from '../src/utils/slotTime.js';

let app;
let memoryServer;
let hostAgent;
let customerAgent;
let facilityId;
let courtId;
let bookingId;
let bookingSlot;

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'bookarena-court-lifecycle-secret';
  process.env.CLIENT_URL = 'http://localhost:5173';

  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());

  await Promise.all([User.init(), Facility.init(), Court.init(), Booking.init()]);

  const appModule = await import('../src/app.js');
  app = appModule.default;

  hostAgent = request.agent(app);
  customerAgent = request.agent(app);

  await hostAgent
    .post('/api/auth/register')
    .send({
      name: 'Court Lifecycle Host',
      username: 'courtlifecycle',
      email: 'courtlifecycle@test.dev',
      phone: '9876543288',
      password: 'Password123',
      role: 'host',
    })
    .expect(201);

  await customerAgent
    .post('/api/auth/register')
    .send({
      name: 'Court Lifecycle Customer',
      username: 'courtcustomer',
      email: 'courtcustomer@test.dev',
      phone: '9876543289',
      password: 'Password123',
      role: 'customer',
    })
    .expect(201);

  const facilityResponse = await hostAgent
    .post('/api/host/facilities')
    .send({
      name: 'Lifecycle Arena',
      description:
        'A complete facility used to verify court activate, deactivate and delete behaviour.',
      address: {
        line1: '18 Lifecycle Road',
        area: 'Gachibowli',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500032',
      },
      phone: '9876543287',
      location: { type: 'Point', coordinates: [78.3489, 17.4401] },
      openingTime: '06:00',
      closingTime: '23:00',
      openDays: [0, 1, 2, 3, 4, 5, 6],
      images: [{ url: 'https://example.com/lifecycle.jpg', publicId: 'test/lifecycle' }],
    })
    .expect(201);

  facilityId = facilityResponse.body.data.facility._id;

  // Court availability is only bookable for approved facilities.
  await Facility.updateOne({ _id: facilityId }, { status: 'approved' });

  const courtResponse = await hostAgent
    .post(`/api/host/facilities/${facilityId}/courts`)
    .send({
      name: 'Lifecycle Court',
      sport: 'football',
      environment: 'outdoor',
      surface: 'Artificial grass',
      capacity: 10,
      pricePerSlotPaise: 100000,
      slotDurationMinutes: 60,
    })
    .expect(201);

  courtId = courtResponse.body.data.court._id;

  const date = addDaysToDateString(getIstDateString(), 1);
  const availability = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);

  bookingSlot = availability.body.data.courts[0].slots.find(
    (slot) => slot.state === 'available'
  );
  assert.ok(bookingSlot, 'expected an available slot for the lifecycle test');
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

test('deactivating a court hides it and rejects new holds', async () => {
  const closed = await hostAgent
    .patch(`/api/host/facilities/${facilityId}/courts/${courtId}`)
    .send({ isActive: false })
    .expect(200);

  assert.equal(closed.body.data.court.isActive, false);

  const hostCourts = await hostAgent
    .get(`/api/host/facilities/${facilityId}/courts`)
    .expect(200);
  assert.equal(hostCourts.body.data.length, 1, 'inactive courts stay in the host list');

  const date = addDaysToDateString(getIstDateString(), 1);
  const availability = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);
  assert.equal(availability.body.data.courts.length, 0);

  await customerAgent
    .post('/api/bookings')
    .send({ courtId, startAt: bookingSlot.startAt })
    .expect(422);
});

test('activating a court restores availability and accepts a hold', async () => {
  const reopened = await hostAgent
    .patch(`/api/host/facilities/${facilityId}/courts/${courtId}`)
    .send({ isActive: true })
    .expect(200);

  assert.equal(reopened.body.data.court.isActive, true);

  const date = addDaysToDateString(getIstDateString(), 1);
  const availability = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);
  assert.equal(availability.body.data.courts.length, 1);

  const booking = await customerAgent
    .post('/api/bookings')
    .send({ courtId, startAt: bookingSlot.startAt })
    .expect(201);

  bookingId = booking.body.data.booking._id;
});

test('confirmation rechecks an existing hold when the court or facility closes', async () => {
  await hostAgent
    .patch(`/api/host/facilities/${facilityId}/courts/${courtId}`)
    .send({ isActive: false })
    .expect(200);

  const closedCourt = await customerAgent
    .post(`/api/bookings/${bookingId}/confirm`)
    .expect(422);
  assert.match(closedCourt.body.message, /no longer available/i);

  const stillPending = await Booking.findById(bookingId).lean();
  assert.equal(stillPending.status, 'pending', 'a failed confirmation keeps the hold pending');

  await hostAgent
    .patch(`/api/host/facilities/${facilityId}/courts/${courtId}`)
    .send({ isActive: true })
    .expect(200);

  await Facility.updateOne({ _id: facilityId }, { status: 'suspended' });

  const suspendedFacility = await customerAgent
    .post(`/api/bookings/${bookingId}/confirm`)
    .expect(422);
  assert.match(suspendedFacility.body.message, /not accepting bookings/i);

  await Facility.updateOne({ _id: facilityId }, { status: 'approved' });
});

test('deleting a court is permanent and frees its name for reuse', async () => {
  const deleted = await hostAgent
    .delete(`/api/host/facilities/${facilityId}/courts/${courtId}`)
    .expect(200);

  assert.equal(deleted.body.data.deleted, true);

  const hostCourts = await hostAgent
    .get(`/api/host/facilities/${facilityId}/courts`)
    .expect(200);
  assert.equal(hostCourts.body.data.length, 0);
  assert.equal(await Court.findById(courtId), null);

  const storedBooking = await Booking.findById(bookingId).lean();
  assert.ok(storedBooking, 'historical bookings must remain');

  await customerAgent.get(`/api/bookings/${bookingId}`).expect(200);

  const date = addDaysToDateString(getIstDateString(), 1);
  const availability = await request(app)
    .get(`/api/facilities/${facilityId}/availability`)
    .query({ date })
    .expect(200);
  assert.equal(availability.body.data.courts.length, 0);

  await customerAgent
    .post('/api/bookings')
    .send({ courtId, startAt: bookingSlot.startAt })
    .expect(404);

  const recreated = await hostAgent
    .post(`/api/host/facilities/${facilityId}/courts`)
    .send({
      name: 'Lifecycle Court',
      sport: 'football',
      environment: 'outdoor',
      surface: 'Artificial grass',
      capacity: 10,
      pricePerSlotPaise: 100000,
      slotDurationMinutes: 60,
    })
    .expect(201);

  assert.equal(recreated.body.data.court.name, 'Lifecycle Court');

  const duplicateActive = await hostAgent
    .post(`/api/host/facilities/${facilityId}/courts`)
    .send({
      name: 'Lifecycle Court',
      sport: 'football',
      environment: 'outdoor',
      pricePerSlotPaise: 100000,
      slotDurationMinutes: 60,
    })
    .expect(409);

  assert.match(duplicateActive.body.message, /already exists/i);
});

test('admin can approve a facility that has zero courts', async () => {
  const adminAgent = request.agent(app);

  await User.create({
    name: 'Court Lifecycle Admin',
    email: 'courtadmin@test.dev',
    password: 'Password123',
    role: 'admin',
    username: 'courtadmin',
    normalizedUsername: 'courtadmin',
    phone: '9876543286',
  });

  await adminAgent
    .post('/api/auth/login')
    .send({ email: 'courtadmin@test.dev', password: 'Password123' })
    .expect(200);

  const created = await hostAgent
    .post('/api/host/facilities')
    .send({
      name: 'Zero Court Arena',
      description:
        'A complete facility description for testing approval without any courts attached.',
      address: {
        line1: '20 Zero Court Road',
        area: 'Gachibowli',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500032',
      },
      location: { type: 'Point', coordinates: [78.349, 17.4402] },
      openingTime: '06:00',
      closingTime: '23:00',
      openDays: [0, 1, 2, 3, 4, 5, 6],
    })
    .expect(201);

  assert.equal(created.body.data.facility.status, 'pending');
  assert.equal(await Court.countDocuments({ facility: created.body.data.facility._id }), 0);

  const approval = await adminAgent
    .post(`/api/admin/facilities/${created.body.data.facility._id}/approve`)
    .expect(200);

  assert.equal(approval.body.data.facility.status, 'approved');
});
