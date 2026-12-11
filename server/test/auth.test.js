import test from 'node:test';
import assert from 'node:assert/strict';

const API = process.env.API || 'http://localhost:4000/api';
const post = (p, body, token) => fetch(API + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
const get = (p, token) => fetch(API + p, { headers: token ? { authorization: `Bearer ${token}` } : {} });
const login = async (email) => (await (await post('/auth/login', { email, password: 'Password@123' })).json());

test('rejects wrong password and unknown user with same message', async () => {
  const a = await post('/auth/login', { email: 'admin@college.edu', password: 'nope' });
  const b = await post('/auth/login', { email: 'ghost@college.edu', password: 'nope' });
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.equal((await a.json()).error, (await b.json()).error);
});
test('validates login input', async () => {
  const r = await post('/auth/login', { email: 'not-an-email', password: '' });
  assert.equal(r.status, 400);
});
test('protected routes need a token and reject tampered tokens', async () => {
  assert.equal((await get('/dashboard')).status, 401);
  const { token } = await login('admin@college.edu');
  assert.equal((await get('/dashboard', token + 'x')).status, 401);
  assert.equal((await get('/auth/me', token)).status, 200);
});
test('admin sees all departments and all assets', async () => {
  const { token, user } = await login('admin@college.edu');
  assert.equal(user.role, 'admin');
  const d = await (await get('/dashboard', token)).json();
  assert.equal(d.stats.total, 132);
  assert.equal(d.byDepartment.length, 6);
  assert.equal(d.byDepartment.reduce((s, x) => s + x.total, 0), 132);
});
test('department head only sees own department', async () => {
  const { token } = await login('head.cse@college.edu');
  const { assets } = await (await get('/assets?limit=100', token)).json();
  assert.ok(assets.length > 0);
  assert.ok(assets.every((a) => a.department_code === 'CSE'));
  const d = await (await get('/dashboard', token)).json();
  assert.equal(d.byDepartment, undefined);
  assert.equal(d.stats.total, assets.length);
  const other = await (await get('/assets?limit=100&department_id=2', token)).json();
  assert.ok(other.assets.every((a) => a.department_code === 'CSE'));
});
test('staff only sees assets allotted to them', async () => {
  const { token, user } = await login('rohit.cse@college.edu');
  const d = await (await get('/dashboard', token)).json();
  const { assets } = await (await get('/assets?limit=100', token)).json();
  assert.equal(assets.length, d.myAssets.length);
  assert.ok(assets.every((a) => a.allotted_to === user.name));
  assert.equal(d.transfers, undefined);
});
