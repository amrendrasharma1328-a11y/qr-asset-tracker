import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { pool } from './db.js';

// Deterministic PRNG so seed data is reproducible
let s = 42;
const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const DEPTS = [
  ['CSE', 'Computer Science & Engineering'], ['ECE', 'Electronics & Communication'],
  ['MECH', 'Mechanical Engineering'], ['CIVIL', 'Civil Engineering'],
  ['LIB', 'Central Library'], ['ADM', 'Administration'],
];
const CATALOG = {
  CSE: [['Dell OptiPlex Desktop', 'Computer', 48000], ['Cisco Catalyst Switch', 'Networking', 92000], ['Epson Projector', 'AV Equipment', 56000], ['GPU Workstation', 'Computer', 185000]],
  ECE: [['Digital Oscilloscope', 'Lab Equipment', 74000], ['Function Generator', 'Lab Equipment', 31000], ['Soldering Station', 'Lab Equipment', 9500], ['Spectrum Analyzer', 'Lab Equipment', 240000]],
  MECH: [['CNC Lathe Machine', 'Machinery', 650000], ['3D Printer', 'Machinery', 88000], ['Universal Testing Machine', 'Lab Equipment', 420000], ['Bench Grinder', 'Machinery', 14000]],
  CIVIL: [['Total Station', 'Survey Equipment', 310000], ['Theodolite', 'Survey Equipment', 68000], ['Concrete Mixer', 'Machinery', 52000], ['Compression Tester', 'Lab Equipment', 175000]],
  LIB: [['Barcode Scanner', 'Electronics', 6500], ['Reading Table', 'Furniture', 12000], ['Book Rack Unit', 'Furniture', 18000], ['Desktop Computer', 'Computer', 42000]],
  ADM: [['Laser Printer', 'Office Equipment', 28000], ['Executive Chair', 'Furniture', 15000], ['Split AC 1.5T', 'Appliance', 46000], ['Photocopier', 'Office Equipment', 95000]],
};
const ROOMS = { CSE: ['CS-101', 'CS-102', 'CS-Lab1', 'CS-Lab2', 'CS-Store'], ECE: ['EC-201', 'EC-Lab1', 'EC-Lab2', 'EC-Store'], MECH: ['ME-Workshop', 'ME-Lab1', 'ME-Store'], CIVIL: ['CV-Survey', 'CV-Lab1', 'CV-Store'], LIB: ['LIB-Hall', 'LIB-Reading', 'LIB-Store'], ADM: ['ADM-Office', 'ADM-Registrar', 'ADM-Store'] };
const STATUSES = ['in_use', 'in_use', 'in_use', 'in_use', 'in_store', 'in_store', 'under_repair', 'disposed'];
const daysAgo = (n) => new Date(Date.now() - n * 86400000);

async function main() {
  await pool.query(fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

  const dept = {};
  for (const [code, name] of DEPTS) {
    dept[code] = (await pool.query('INSERT INTO departments(code,name) VALUES($1,$2) RETURNING id', [code, name])).rows[0].id;
  }
  const hash = await bcrypt.hash('Password@123', 12);
  const addUser = async (name, email, role, code) =>
    (await pool.query('INSERT INTO users(name,email,password_hash,role,department_id) VALUES($1,$2,$3,$4,$5) RETURNING id', [name, email, hash, role, code ? dept[code] : null])).rows[0].id;

  const admin = await addUser('Dr. Rajesh Verma', 'admin@college.edu', 'admin', null);
  const heads = {}, staff = {};
  const HEADS = { CSE: 'Dr. Anita Sharma', ECE: 'Dr. Vikram Singh', MECH: 'Dr. Suresh Patel', CIVIL: 'Dr. Meera Iyer', LIB: 'Mrs. Kavita Joshi', ADM: 'Mr. Anil Gupta' };
  for (const c of Object.keys(HEADS)) heads[c] = await addUser(HEADS[c], `head.${c.toLowerCase()}@college.edu`, 'department_head', c);
  const STAFF = { CSE: ['Rohit Mehra', 'Priya Nair'], ECE: ['Sanjay Kulkarni'], MECH: ['Deepak Yadav'], CIVIL: ['Neha Tiwari'], LIB: ['Ramesh Dubey'], ADM: ['Pooja Saxena'] };
  const staffByDept = {};
  for (const c of Object.keys(STAFF)) {
    staffByDept[c] = [];
    for (const n of STAFF[c]) {
      const id = await addUser(n, `${n.split(' ')[0].toLowerCase()}.${c.toLowerCase()}@college.edu`, 'staff', c);
      staff[n] = id; staffByDept[c].push(id);
    }
  }

  let n = 0;
  for (const c of Object.keys(CATALOG)) {
    for (let i = 0; i < 22; i++) {
      const [name, category, base] = pick(CATALOG[c]);
      const status = pick(STATUSES);
      const pd = daysAgo(60 + Math.floor(rnd() * 1800));
      const cost = Math.round(base * (0.9 + rnd() * 0.2));
      const room = status === 'in_store' ? ROOMS[c].at(-1) : pick(ROOMS[c]);
      const code = `${c}-${pd.getFullYear()}-${String(++n).padStart(4, '0')}`;
      const { id } = (await pool.query(
        `INSERT INTO assets(asset_code,qr_identifier,name,category,purchase_date,cost,department_id,room,status,created_at,updated_at)
         VALUES($1,$2,$3,$4,$5::date,$6,$7,$8,$9,$5::timestamptz,$10) RETURNING id`,
        [code, randomUUID(), name, category, pd, cost, dept[c], room, status, daysAgo(Math.floor(rnd() * 30))])).rows[0];

      await pool.query(`INSERT INTO activity_log(asset_id,user_id,department_id,action,details,created_at) VALUES($1,$2,$3,'created',$4,$5)`,
        [id, heads[c], dept[c], `Registered ${name} in ${room}`, daysAgo(Math.floor(rnd() * 40))]);
      if (status === 'in_use' && rnd() < 0.55) {
        const u = pick(staffByDept[c]);
        await pool.query('INSERT INTO asset_allotments(asset_id,user_id,allotted_by,allotted_at) VALUES($1,$2,$3,$4)', [id, u, heads[c], daysAgo(Math.floor(rnd() * 90))]);
        await pool.query(`INSERT INTO activity_log(asset_id,user_id,department_id,action,details,created_at) VALUES($1,$2,$3,'allotted','Allotted to staff member',$4)`, [id, heads[c], dept[c], daysAgo(Math.floor(rnd() * 20))]);
      }
      if (status === 'under_repair') await pool.query(`INSERT INTO activity_log(asset_id,user_id,department_id,action,details,created_at) VALUES($1,$2,$3,'status_changed','In Use → Under Repair',$4)`, [id, heads[c], dept[c], daysAgo(Math.floor(rnd() * 10))]);
      if (status === 'disposed') await pool.query(`INSERT INTO activity_log(asset_id,user_id,department_id,action,details,created_at) VALUES($1,$2,$3,'status_changed','Marked as Disposed',$4)`, [id, admin, dept[c], daysAgo(Math.floor(rnd() * 15))]);
      // some transfers
      if (rnd() < 0.15) {
        const codes = Object.keys(dept), to = pick(codes.filter((x) => x !== c));
        await pool.query(`INSERT INTO asset_transfers(asset_id,from_department_id,to_department_id,from_room,to_room,transferred_by,action,reason,created_at) VALUES($1,$2,$3,$4,$5,$6,'transferred','Reallocation per requirement',$7)`,
          [id, dept[to], dept[c], ROOMS[to].at(-1), room, admin, daysAgo(Math.floor(rnd() * 30))]);
        await pool.query(`INSERT INTO activity_log(asset_id,user_id,department_id,action,details,created_at) VALUES($1,$2,$3,'transferred',$4,$5)`, [id, admin, dept[c], `Transferred ${to} → ${c}`, daysAgo(Math.floor(rnd() * 30))]);
      }
    }
  }
  const counts = (await pool.query('SELECT (SELECT count(*) FROM users) u,(SELECT count(*) FROM assets) a,(SELECT count(*) FROM asset_allotments) al,(SELECT count(*) FROM asset_transfers) t')).rows[0];
  console.log('Seeded:', counts);
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
