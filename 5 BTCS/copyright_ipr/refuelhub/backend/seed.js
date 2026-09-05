const { seedDB } = require('./db');

console.log("🌱 Re-seeding RefuelHub Database...");
seedDB();
console.log("✅ Seed completed. Pre-populated demo records created.");
