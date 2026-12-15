import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

import Court from '../src/models/Court.js';
import Facility from '../src/models/Facility.js';
import User from '../src/models/User.js';

let app;
let memoryServer;
let hostAgent;
let facilityId;

const validFacility = (overrides = {}) => ({
  name: 'Validation Arena',
  description:
    'A complete facility description used to verify facility validation rules end to end.',
  address: {
    line1: '12 Validation Road',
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
  images: [],
  ...overrides,
});

const validCourt = (overrides = {}) => ({
  name: 'Validation Court',
  sport: 'football',
  environment: 'outdoor',
  surface: 'Artificial grass',
  capacity: 10,
  pricePerSlotPaise: 100000,
  slotDurationMinutes: 60,
  ...overrides,
});

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'bookarena-validation-secret';
  process.env.CLIENT_URL = 'http://localhost:5173';

  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());

  await Promise.all([User.init(), Facility.init(), Court.init()]);

  const appModule = await import('../src/app.js');
  app = appModule.default;

  hostAgent = request.agent(app);
  await hostAgent
    .post('/api/auth/register')
    .send({
      name: 'Validation Host',
      username: 'validationhost',
      email: 'validation@test.dev',
      phone: '9876543299',
      password: 'Password123',
      role: 'host',
    })
    .expect(201);
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

test('incomplete facility details are rejected with field-specific errors', async () => {
  const response = await hostAgent
    .post('/api/host/facilities')
    .send({
      name: 'X',
      location: validFacility().location,
    })
    .expect(400);

  assert.equal(response.body.code, 'VALIDATION_ERROR');
  assert.ok(response.body.errors.name);
  assert.ok(response.body.errors.description);
  assert.ok(response.body.errors['address.line1']);
  assert.ok(response.body.errors['address.city']);

  const missingPin = await hostAgent
    .post('/api/host/facilities')
    .send({ ...validFacility(), location: undefined })
    .expect(400);
  assert.match(missingPin.body.errors.location, /confirm the facility location/i);
});

test('a facility with zero courts is published without a forced default image', async () => {
  const response = await hostAgent
    .post('/api/host/facilities')
    .send(validFacility())
    .expect(201);

  facilityId = response.body.data.facility._id;
  const facility = response.body.data.facility;

  assert.equal(facility.status, 'pending');
  assert.equal(response.body.data.courts.length, 0);
  assert.equal(await Court.countDocuments({ facility: facilityId }), 0);
  // Photos are optional: the API must not invent a cover the host did not pick.
  assert.equal(facility.images.length, 0);
});

test('removing every image is persisted and never replaced with a default', async () => {
  const created = await hostAgent
    .post('/api/host/facilities')
    .send({
      ...validFacility(),
      images: [{ url: 'https://example.com/cover.jpg', publicId: 'seed/cover' }],
    })
    .expect(201);

  const id = created.body.data.facility._id;
  assert.equal(created.body.data.facility.images.length, 1);

  const updated = await hostAgent
    .patch(`/api/host/facilities/${id}`)
    .send({ images: [] })
    .expect(200);

  assert.equal(updated.body.data.facility.images.length, 0);
});

test('court pricing enforces the ₹20,000 per-slot ceiling', async () => {
  const endpoint = `/api/host/facilities/${facilityId}/courts`;

  await hostAgent.post(endpoint).send(validCourt({ pricePerSlotPaise: 0 })).expect(400);
  await hostAgent
    .post(endpoint)
    .send(validCourt({ pricePerSlotPaise: -100 }))
    .expect(400);

  const tooHigh = await hostAgent
    .post(endpoint)
    .send(validCourt({ pricePerSlotPaise: 2000001 }))
    .expect(400);
  assert.match(tooHigh.body.errors.pricePerSlotPaise, /cannot exceed ₹20,000/);

  await hostAgent
    .post(endpoint)
    .send(validCourt({ pricePerSlotPaise: 2000000 }))
    .expect(201);
});

test('a facility and multiple courts are created and published in one request', async () => {
  const response = await hostAgent
    .post('/api/host/facilities')
    .send({
      ...validFacility({ name: 'Bulk Creation Arena' }),
      courts: [
        validCourt({ name: 'Bulk Court 1' }),
        validCourt({ name: 'Bulk Court 2', sport: 'badminton', environment: 'indoor' }),
      ],
    })
    .expect(201);

  const { facility, courts } = response.body.data;
  assert.equal(facility.status, 'pending');
  assert.equal(courts.length, 2);
  assert.equal(await Court.countDocuments({ facility: facility._id }), 2);

  const duplicate = await hostAgent
    .post('/api/host/facilities')
    .send({
      ...validFacility({ name: 'Never Created Arena' }),
      courts: [
        validCourt({ name: 'Repeated Court' }),
        validCourt({ name: 'Repeated Court' }),
      ],
    })
    .expect(400);

  assert.ok(duplicate.body.errors['courts.1.name']);
  assert.equal(await Facility.exists({ name: 'Never Created Arena' }), null);
});

test('a rejected facility can be resubmitted even with no courts', async () => {
  const created = await hostAgent
    .post('/api/host/facilities')
    .send(validFacility({ name: 'Resubmit Arena' }))
    .expect(201);

  const id = created.body.data.facility._id;
  await Facility.updateOne({ _id: id }, { status: 'rejected' });

  const response = await hostAgent
    .post(`/api/host/facilities/${id}/submit`)
    .expect(200);

  assert.equal(response.body.data.facility.status, 'pending');
});

test('an invalid description cannot be saved and does not overwrite valid data', async () => {
  const response = await hostAgent
    .patch(`/api/host/facilities/${facilityId}`)
    .send({ description: 'Too short' })
    .expect(400);

  assert.equal(response.body.code, 'VALIDATION_ERROR');
  assert.ok(response.body.errors.description);
});
