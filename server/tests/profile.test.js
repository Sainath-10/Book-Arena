import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

import User from '../src/models/User.js';
import { normalizeUsername } from '../src/utils/validation.js';

let app;
let memoryServer;
let customerAgent;
let hostAgent;
let adminAgent;

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'bookarena-profile-secret';
  process.env.CLIENT_URL = 'http://localhost:5173';

  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
  await User.init();

  const appModule = await import('../src/app.js');
  app = appModule.default;

  customerAgent = request.agent(app);
  hostAgent = request.agent(app);
  adminAgent = request.agent(app);

  await customerAgent
    .post('/api/auth/register')
    .send({
      name: 'Profile Customer',
      username: 'profilecustomer',
      email: 'profilecustomer@test.dev',
      phone: '9876543271',
      password: 'Password123',
      role: 'customer',
    })
    .expect(201);

  await hostAgent
    .post('/api/auth/register')
    .send({
      name: 'Profile Host',
      username: 'profileowner',
      email: 'profileowner@test.dev',
      phone: '9876543272',
      password: 'Password123',
      role: 'host',
    })
    .expect(201);

  await User.create({
    name: 'Profile Admin',
    email: 'profileadmin@test.dev',
    password: 'Password123',
    role: 'admin',
    username: 'profileadmin',
    normalizedUsername: normalizeUsername('profileadmin'),
    phone: '9876543273',
  });

  await adminAgent
    .post('/api/auth/login')
    .send({ email: 'profileadmin@test.dev', password: 'Password123' })
    .expect(200);
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

test('each role can load its own profile', async () => {
  const expectations = [
    [customerAgent, 'customer', 'profilecustomer'],
    [hostAgent, 'host', 'profileowner'],
    [adminAgent, 'admin', 'profileadmin'],
  ];

  for (const [agent, role, username] of expectations) {
    const response = await agent.get('/api/auth/me').expect(200);
    assert.equal(response.body.data.user.role, role);
    assert.equal(response.body.data.user.username, username);
    assert.ok(response.body.data.user.email);
  }
});

test('profile updates persist name, username, phone and avatar', async () => {
  const response = await customerAgent
    .patch('/api/users/me')
    .send({
      name: 'Updated Profile Customer',
      username: 'updated_customer',
      phone: '+91 98765 43210',
      avatar: { url: 'https://example.com/avatar.jpg', publicId: 'test/avatar' },
    })
    .expect(200);

  assert.equal(response.body.data.user.name, 'Updated Profile Customer');
  assert.equal(response.body.data.user.username, 'updated_customer');
  assert.equal(response.body.data.user.phone, '+919876543210');
  assert.equal(response.body.data.user.avatar.url, 'https://example.com/avatar.jpg');

  const refreshed = await customerAgent.get('/api/auth/me').expect(200);
  assert.equal(refreshed.body.data.user.name, 'Updated Profile Customer');
  assert.equal(refreshed.body.data.user.username, 'updated_customer');
});

test('profile validation rejects malformed and duplicate values', async () => {
  const invalidUsername = await customerAgent
    .patch('/api/users/me')
    .send({ username: 'bad username!' })
    .expect(400);
  assert.ok(invalidUsername.body.errors.username);

  const invalidPhone = await customerAgent
    .patch('/api/users/me')
    .send({ phone: '12345' })
    .expect(400);
  assert.ok(invalidPhone.body.errors.phone);

  const duplicate = await customerAgent
    .patch('/api/users/me')
    .send({ username: 'profileowner' })
    .expect(409);
  assert.equal(duplicate.body.code, 'USERNAME_EXISTS');
  assert.ok(duplicate.body.errors.username);
});

test('profile access stays role-scoped', async () => {
  await customerAgent.get('/api/host/dashboard').expect(403);
  await customerAgent.get('/api/admin/dashboard').expect(403);
  await hostAgent.get('/api/admin/dashboard').expect(403);
  await adminAgent.get('/api/host/dashboard').expect(403);

  const adminUpdate = await adminAgent
    .patch('/api/users/me')
    .send({ name: 'Updated Profile Admin' })
    .expect(200);
  assert.equal(adminUpdate.body.data.user.role, 'admin');
  assert.equal(adminUpdate.body.data.user.name, 'Updated Profile Admin');
});
