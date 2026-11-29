const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DB_FILE = path.join(__dirname, 'data', 'refuelhub.db');
const LEGACY_FILE = path.join(__dirname, 'db.json');
const ENTITY_TABLES = {
  users: 'users',
  routeStops: 'route_stops',
  menuItems: 'menu_items',
  orders: 'orders',
  members: 'members',
  partners: 'partners',
  chatMessages: 'chat_messages',
  spoilageLogs: 'spoilage_logs',
  badges: 'badges',
  checkins: 'checkins'
};

function createDatabase() {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const database = new DatabaseSync(DB_FILE);
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS location (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS route_stops (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS menu_items (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS partners (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS chat_messages (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS spoilage_logs (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS badges (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS checkins (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  `);
  return database;
}

function parseLegacyData() {
  if (!fs.existsSync(LEGACY_FILE)) return null;
  return JSON.parse(fs.readFileSync(LEGACY_FILE, 'utf8'));
}

function writeEntity(database, table, id, value) {
  database.prepare(`INSERT OR REPLACE INTO ${table} (id, data) VALUES (?, ?)`).run(String(id), JSON.stringify(value));
}

function loadDatabase(database) {
  const data = { location: null };
  for (const [property, table] of Object.entries(ENTITY_TABLES)) {
    data[property] = database.prepare(`SELECT data FROM ${table}`).all().map(row => JSON.parse(row.data));
  }
  const location = database.prepare('SELECT data FROM location WHERE id = 1').get();
  data.location = location ? JSON.parse(location.data) : null;
  return data;
}

function saveDB(data) {
  const database = createDatabase();
  database.exec('BEGIN');
  try {
    database.prepare('DELETE FROM location').run();
    writeEntity(database, 'location', 1, data.location);
    for (const [property, table] of Object.entries(ENTITY_TABLES)) {
      database.prepare(`DELETE FROM ${table}`).run();
      for (const item of data[property] || []) writeEntity(database, table, item.id, item);
    }
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  } finally {
    database.close();
  }
}

function initDB() {
  const database = createDatabase();
  const seeded = database.prepare('SELECT 1 FROM location WHERE id = 1').get();
  database.close();
  if (seeded) {
    const currentDatabase = createDatabase();
    const data = loadDatabase(currentDatabase);
    currentDatabase.close();
    const admin = data.users.find(user => user.id === 'usr-admin');
    const adminUsername = process.env.ADMIN_USERNAME || 'admin';
    const adminPassword = process.env.ADMIN_PASSWORD || 'refuelhub2026';
    if (admin && (admin.username !== adminUsername || admin.email !== (process.env.ADMIN_EMAIL || admin.email) || admin.passwordHash !== adminPassword)) {
      admin.username = adminUsername;
      admin.email = process.env.ADMIN_EMAIL || (adminUsername.includes('@') ? adminUsername : admin.email);
      admin.passwordHash = adminPassword;
      saveDB(data);
    }
    return;
  }

  const legacyData = parseLegacyData();
  if (!legacyData) throw new Error('No seed data found for RefuelHub database');

  const adminUsername = process.env.ADMIN_USERNAME || 'admin';
  const adminPassword = process.env.ADMIN_PASSWORD || 'refuelhub2026';
  if (!legacyData.users.some(user => user.username === adminUsername)) {
    legacyData.users.unshift({
      id: 'usr-admin',
      username: adminUsername,
      email: process.env.ADMIN_EMAIL || (adminUsername.includes('@') ? adminUsername : 'admin@refuelhub.local'),
      passwordHash: adminPassword,
      name: 'RefuelHub Vendor',
      role: 'vendor'
    });
  }
  saveDB(legacyData);
}

function getDB() {
  initDB();
  const database = createDatabase();
  const data = loadDatabase(database);
  database.close();
  return data;
}

function seedDB() {
  const data = parseLegacyData();
  if (!data) throw new Error('Legacy seed file is missing');
  saveDB(data);
  initDB();
  console.log('Database seeded successfully');
}

module.exports = { getDB, saveDB, seedDB };
