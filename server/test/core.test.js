import test from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.js';

const API = process.env.API || 'http://localhost:4000/api';
const request = async (path, options = {}) => {
  const response = await fetch(API + path, {
    ...options,
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      ...options.headers,
    },
  });
  const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text();
  return { response, data };
};
const login = async (email) => {
  const { data } = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'Password@123' }),
  });
  return data.token;
};

test('core asset, QR, allotment, transfer, reports and history workflows', async () => {
  const token = await login('admin@college.edu');
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const body = {
    name: `Integration Test Asset ${suffix}`,
    category: 'Test Equipment',
    purchase_date: '2026-01-15',
    cost: 12500,
    department_id: 1,
    room: 'CS-Test',
    status: 'in_store',
  };

  const created = await request('/assets', { method: 'POST', token, body: JSON.stringify(body) });
  assert.equal(created.response.status, 201);
  const asset = created.data.asset;

  const categories = await request('/assets/categories', { token });
  assert.equal(categories.response.status, 200);
  assert.ok(categories.data.categories.includes(body.category));

  const duplicate = await request('/assets', { method: 'POST', token, body: JSON.stringify(body) });
  assert.equal(duplicate.response.status, 409);

  const edited = await request(`/assets/${asset.id}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ room: 'CS-Test-2', status: 'under_repair' }),
  });
  assert.equal(edited.response.status, 200);
  assert.equal(edited.data.asset.room, 'CS-Test-2');

  const publicQr = await request(`/public/assets/${asset.qr_identifier}`);
  assert.equal(publicQr.response.status, 200);
  assert.equal(publicQr.data.asset.name, body.name);
  assert.equal(publicQr.data.asset.cost, undefined);

  const label = await request(`/assets/${asset.id}/qr-label.svg`, { token });
  assert.equal(label.response.status, 200);
  assert.match(label.response.headers.get('content-type'), /image\/svg\+xml/);

  const sheet = await request(`/assets/qr-sheet?ids=${asset.id}`, { token });
  assert.equal(sheet.response.status, 200);
  assert.match(sheet.response.headers.get('content-type'), /text\/html/);

  const invalidQr = await request('/public/assets/not-a-valid-code');
  assert.equal(invalidQr.response.status, 404);

  const users = await request('/management/users?department_id=1&role=staff', { token });
  assert.equal(users.response.status, 200);
  const firstStaff = users.data.users[0];
  const secondStaff = users.data.users[1];

  const allotted = await request(`/assets/${asset.id}/allot`, {
    method: 'POST',
    token,
    body: JSON.stringify({ user_id: firstStaff.id, reason: 'Integration test allotment' }),
  });
  assert.equal(allotted.response.status, 201);

  const duplicateAllotment = await request(`/assets/${asset.id}/allot`, {
    method: 'POST',
    token,
    body: JSON.stringify({ user_id: secondStaff.id }),
  });
  assert.equal(duplicateAllotment.response.status, 409);

  const transferred = await request(`/assets/${asset.id}/transfer`, {
    method: 'POST',
    token,
    body: JSON.stringify({
      to_department_id: 1,
      to_user_id: secondStaff.id,
      to_room: 'CS-Test-3',
      reason: 'Integration test transfer',
    }),
  });
  assert.equal(transferred.response.status, 200);

  const detail = await request(`/assets/${asset.id}`, { token });
  assert.equal(detail.response.status, 200);
  assert.equal(detail.data.history.length, 2);
  assert.equal(detail.data.history[0].action, 'transferred');

  const historyId = detail.data.history[0].id;
  await assert.rejects(
    pool.query('UPDATE asset_transfers SET reason=$1 WHERE id=$2', ['changed', historyId]),
    /immutable/,
  );

  const blockedDelete = await request(`/assets/${asset.id}`, { method: 'DELETE', token });
  assert.equal(blockedDelete.response.status, 409);

  const report = await request('/reports/summary', { token });
  assert.equal(report.response.status, 200);
  assert.ok(report.data.totals.total >= 1);

  const csv = await request('/reports/export.csv', { token });
  assert.equal(csv.response.status, 200);
  assert.match(csv.data, /Asset code/);
});
