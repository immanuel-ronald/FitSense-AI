require('dotenv').config();
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");
const { body, validationResult } = require("express-validator");
const { getDB, saveDB } = require("./db");

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || "refuelhub_secret_key";

function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array().map(error => ({ field: error.path, message: error.msg })) });
  next();
}

const loginValidation = [
  body("username").optional().isString().trim().withMessage("Username must be text."),
  body("email").optional().isEmail().withMessage("Email must be valid."),
  body("password").isString().trim().notEmpty().withMessage("Password is required."),
  body().custom(value => value.username || value.email).withMessage("Username or email is required.")
];

// ─── AUTH MIDDLEWARE ──────────────────────────────────────────────────────────
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Access denied. Authentication token required." });
  }
  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token." });
  }
}

app.use("/api", (req, res, next) => {
  if (req.path === "/auth/login") return next();
  return authMiddleware(req, res, next);
});

// ─── AUTH ROUTES ──────────────────────────────────────────────────────────────

app.post("/api/auth/login", loginValidation, validateRequest, (req, res) => {
  const { username, email, password } = req.body;

  const db = getDB();
  const identity = (username || email).toLowerCase();
  const user = db.users.find(u => (u.username || u.email || "").toLowerCase() === identity);

  if (!user || user.passwordHash !== password) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  const token = jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: "7d" }
  );

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      phone: user.phone || ""
    }
  });
});

app.post("/api/auth/register", [
  body("name").isString().trim().isLength({ min: 2 }).withMessage("Name must be at least 2 characters."),
  body("email").isEmail().normalizeEmail().withMessage("A valid email is required."),
  body("password").isString().isLength({ min: 8 }).withMessage("Password must be at least 8 characters."),
  body("phone").optional().isMobilePhone("any").withMessage("Phone must be valid.")
], validateRequest, (req, res) => {
  const { name, email, password, phone } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email, and password are required." });
  }

  const db = getDB();
  const exists = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (exists) {
    return res.status(400).json({ error: "An account with this email already exists." });
  }

  const newUser = {
    id: `usr-${uuidv4().slice(0, 8)}`,
    name,
    email: email.toLowerCase(),
    passwordHash: password,
    role: "customer",
    phone: phone || "9876543210"
  };

  db.users.push(newUser);

  // Also auto-add as a Member for loyalty tracking
  const newMember = {
    id: uuidv4(),
    name,
    phone: phone || "9876543210",
    email: email.toLowerCase(),
    plan: "weekly",
    joinDate: new Date().toISOString().split("T")[0],
    nextBillingDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    status: "active",
    totalOrders: 0,
    streakCount: 1,
    loyaltyPoints: 50,
    freeRewardsAvailable: 0,
    referralCode: `${name.split(' ')[0].toUpperCase()}-RUNS`,
    totalReferrals: 0,
    preferredStop: "Cubbon Park Main Gate"
  };
  db.members.unshift(newMember);

  saveDB(db);

  const token = jwt.sign(
    { id: newUser.id, email: newUser.email, name: newUser.name, role: newUser.role },
    JWT_SECRET,
    { expiresIn: "24h" }
  );

  res.status(201).json({
    token,
    user: {
      id: newUser.id,
      email: newUser.email,
      name: newUser.name,
      role: newUser.role,
      phone: newUser.phone
    }
  });
});

app.get("/api/auth/me", authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

// ─── RAZORPAY PAYMENT SIMULATOR ENDPOINTS ──────────────────────────────────────

app.post("/api/payments/create-order", [
  body("amount").optional().isFloat({ min: 1 }).withMessage("Amount must be greater than zero."),
  body("customerName").optional().isString().trim().withMessage("Customer name must be text."),
  body("phone").optional().isMobilePhone("any").withMessage("Phone must be valid.")
], validateRequest, (req, res) => {
  const { amount, customerName, phone } = req.body;
  const razorpayOrderId = `order_rzp_${uuidv4().slice(0, 10)}`;
  
  res.json({
    success: true,
    razorpayOrderId,
    amount: amount || 199,
    currency: "INR",
    merchantName: "RefuelHub Mobile Food Truck",
    upiId: "refuelhub@upi",
    qrCodeData: `upi://pay?pa=refuelhub@upi&pn=RefuelHub&am=${amount || 199}&cu=INR&tn=${razorpayOrderId}`
  });
});

app.post("/api/payments/verify", [
  body("razorpayOrderId").isString().trim().notEmpty().withMessage("Razorpay order ID is required."),
  body("orderId").optional().isString().trim().withMessage("Order ID must be text."),
  body("paymentMethod").optional().isString().trim().withMessage("Payment method must be text.")
], validateRequest, (req, res) => {
  const { razorpayOrderId, paymentMethod, orderId } = req.body;
  const txnId = `pay_rzp_${uuidv4().slice(0, 10)}`;

  const db = getDB();
  if (orderId) {
    const idx = db.orders.findIndex(o => o.id === orderId);
    if (idx !== -1) {
      db.orders[idx].paymentStatus = "paid";
      db.orders[idx].paymentMethod = paymentMethod || "Razorpay UPI";
      db.orders[idx].paymentTxnId = txnId;
      saveDB(db);
    }
  }

  res.json({
    success: true,
    message: "Payment verified successfully via Razorpay Gateway!",
    transactionId: txnId,
    paymentStatus: "paid",
    timestamp: new Date().toISOString()
  });
});

// ─── LOCATION API ────────────────────────────────────────────────────────────

app.get("/api/location", (req, res) => {
  const db = getDB();
  res.json({
    location: db.location,
    routes: db.routeStops
  });
});

app.patch("/api/location", [
  body("lat").optional().isFloat({ min: -90, max: 90 }).withMessage("Latitude must be between -90 and 90."),
  body("lng").optional().isFloat({ min: -180, max: 180 }).withMessage("Longitude must be between -180 and 180."),
  body("activeStopId").optional().isString().trim().notEmpty().withMessage("Active stop ID must be text.")
], validateRequest, (req, res) => {
  const db = getDB();
  db.location = {
    ...db.location,
    ...req.body,
    lastUpdated: new Date().toISOString()
  };
  if (req.body.activeStopId) {
    db.routeStops = db.routeStops.map(s => ({ ...s, active: s.id === req.body.activeStopId }));
  }
  saveDB(db);
  res.json({ success: true, location: db.location });
});

app.post("/api/location/simulate", validateRequest, (req, res) => {
  const db = getDB();
  const currentIndex = db.routeStops.findIndex(s => s.id === db.location.activeStopId);
  const nextIndex = (currentIndex + 1) % db.routeStops.length;
  const nextStop = db.routeStops[nextIndex];

  db.routeStops = db.routeStops.map((s, idx) => ({ ...s, active: idx === nextIndex }));
  db.location = {
    ...db.location,
    lat: nextStop.lat,
    lng: nextStop.lng,
    activeStopId: nextStop.id,
    activeStopName: nextStop.name,
    status: nextIndex % 2 === 0 ? "Serving" : "In Transit",
    speed: nextIndex % 2 === 0 ? "0 km/h" : "28 km/h",
    lastUpdated: new Date().toISOString()
  };
  saveDB(db);
  res.json({ success: true, location: db.location, nextStop });
});

// ─── ORDERS ROUTES ────────────────────────────────────────────────────────────

app.get("/api/orders", (req, res) => {
  const db = getDB();
  const { date, customerName } = req.query;
  let filtered = db.orders;
  if (date) {
    filtered = filtered.filter(o => o.date === date);
  }
  if (customerName) {
    filtered = filtered.filter(o => o.customerName.toLowerCase().includes(customerName.toLowerCase()));
  }
  res.json(filtered);
});

app.post("/api/orders", [
  body("customerName").isString().trim().notEmpty().withMessage("Customer name is required."),
  body("items").isArray({ min: 1 }).withMessage("At least one menu item is required."),
  body("total").optional().isFloat({ min: 0 }).withMessage("Total must be zero or greater."),
  body("phone").optional().isMobilePhone("any").withMessage("Phone must be valid.")
], validateRequest, (req, res) => {
  const { customerName, items, total } = req.body;
  if (!customerName || !items || items.length === 0) {
    return res.status(400).json({ error: "Customer name and at least 1 menu item are required." });
  }

  const db = getDB();
  const order = {
    id: `ord-${uuidv4().slice(0, 8)}`,
    ...req.body,
    date: req.body.date || new Date().toISOString().split("T")[0],
    time: req.body.time || new Date().toTimeString().slice(0, 5),
    status: req.body.status || "pending",
    paymentMethod: req.body.paymentMethod || "Razorpay UPI",
    paymentStatus: req.body.paymentStatus || "paid",
    paymentTxnId: req.body.paymentTxnId || `pay_rzp_${uuidv4().slice(0, 8)}`,
    isGroupOrder: req.body.isGroupOrder || false,
    loyaltyPointsEarned: Math.round((total || 100) * 0.1)
  };

  db.orders.unshift(order);

  // Auto increment member total orders & streak count if matching member found
  const memberIdx = db.members.findIndex(m => m.name.toLowerCase() === customerName.toLowerCase() || m.phone === req.body.phone);
  if (memberIdx !== -1) {
    db.members[memberIdx].totalOrders += 1;
    db.members[memberIdx].loyaltyPoints += order.loyaltyPointsEarned;
  }

  saveDB(db);
  res.status(201).json(order);
});

app.patch("/api/orders/:id", [
  body("status").optional().isString().trim().notEmpty().withMessage("Status must be text."),
  body("paymentStatus").optional().isString().trim().notEmpty().withMessage("Payment status must be text.")
], validateRequest, (req, res) => {
  const db = getDB();
  const idx = db.orders.findIndex((o) => o.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Order not found" });
  db.orders[idx] = { ...db.orders[idx], ...req.body };
  saveDB(db);
  res.json(db.orders[idx]);
});

app.delete("/api/orders/:id", (req, res) => {
  const db = getDB();
  db.orders = db.orders.filter((o) => o.id !== req.params.id);
  saveDB(db);
  res.json({ success: true });
});

// ─── MEMBERS ROUTES ───────────────────────────────────────────────────────────

app.get("/api/members", (req, res) => {
  const db = getDB();
  res.json(db.members);
});

app.post("/api/members", [
  body("name").isString().trim().isLength({ min: 2 }).withMessage("Name must be at least 2 characters."),
  body("phone").isMobilePhone("any").withMessage("A valid phone is required."),
  body("email").optional().isEmail().withMessage("Email must be valid.")
], validateRequest, (req, res) => {
  const { name, phone } = req.body;
  if (!name || !phone) return res.status(400).json({ error: "Name and phone are required." });

  const db = getDB();
  const member = {
    id: `mem-${uuidv4().slice(0, 8)}`,
    ...req.body,
    joinDate: new Date().toISOString().split("T")[0],
    nextBillingDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    status: "active",
    totalOrders: 0,
    streakCount: 1,
    loyaltyPoints: 50,
    freeRewardsAvailable: 0,
    referralCode: `${name.split(' ')[0].toUpperCase()}-RUNS`
  };
  db.members.unshift(member);
  saveDB(db);
  res.status(201).json(member);
});

app.post("/api/members/:id/streak", validateRequest, (req, res) => {
  const db = getDB();
  const idx = db.members.findIndex((m) => m.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Member not found" });
  
  let m = db.members[idx];
  let newStreak = (m.streakCount || 0) + 1;
  let newFreeRewards = m.freeRewardsAvailable || 0;
  
  if (newStreak % 5 === 0) {
    newFreeRewards += 1;
  }
  
  db.members[idx] = {
    ...m,
    streakCount: newStreak,
    loyaltyPoints: (m.loyaltyPoints || 0) + 25,
    freeRewardsAvailable: newFreeRewards
  };
  saveDB(db);
  res.json(db.members[idx]);
});

app.patch("/api/members/:id", [
  body("name").optional().isString().trim().isLength({ min: 2 }).withMessage("Name must be at least 2 characters."),
  body("phone").optional().isMobilePhone("any").withMessage("Phone must be valid."),
  body("status").optional().isIn(["active", "inactive"]).withMessage("Status must be active or inactive.")
], validateRequest, (req, res) => {
  const db = getDB();
  const idx = db.members.findIndex((m) => m.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Member not found" });
  db.members[idx] = { ...db.members[idx], ...req.body };
  saveDB(db);
  res.json(db.members[idx]);
});

app.delete("/api/members/:id", (req, res) => {
  const db = getDB();
  db.members = db.members.filter((m) => m.id !== req.params.id);
  saveDB(db);
  res.json({ success: true });
});

// ─── PARTNERS ROUTES ──────────────────────────────────────────────────────────

app.get("/api/partners", (req, res) => {
  const db = getDB();
  res.json(db.partners);
});

app.post("/api/partners", [
  body("name").isString().trim().isLength({ min: 2 }).withMessage("Name must be at least 2 characters."),
  body("phone").isMobilePhone("any").withMessage("A valid phone is required."),
  body("email").optional().isEmail().withMessage("Email must be valid.")
], validateRequest, (req, res) => {
  const { name, phone } = req.body;
  if (!name || !phone) return res.status(400).json({ error: "Name and phone are required." });

  const db = getDB();
  const partner = { id: `part-${uuidv4().slice(0, 8)}`, ...req.body };
  db.partners.unshift(partner);
  saveDB(db);
  res.status(201).json(partner);
});

app.patch("/api/partners/:id", [
  body("name").optional().isString().trim().isLength({ min: 2 }).withMessage("Name must be at least 2 characters."),
  body("phone").optional().isMobilePhone("any").withMessage("Phone must be valid."),
  body("email").optional().isEmail().withMessage("Email must be valid.")
], validateRequest, (req, res) => {
  const db = getDB();
  const idx = db.partners.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Partner not found" });
  db.partners[idx] = { ...db.partners[idx], ...req.body };
  saveDB(db);
  res.json(db.partners[idx]);
});

app.delete("/api/partners/:id", (req, res) => {
  const db = getDB();
  db.partners = db.partners.filter((p) => p.id !== req.params.id);
  saveDB(db);
  res.json({ success: true });
});

// ─── MENU ROUTE ───────────────────────────────────────────────────────────────

app.get("/api/menu", (req, res) => {
  const db = getDB();
  res.json(db.menuItems);
});

app.post("/api/menu/:id/rate", [
  body("rating").isFloat({ min: 1, max: 5 }).withMessage("Rating must be between 1 and 5.")
], validateRequest, (req, res) => {
  const db = getDB();
  const idx = db.menuItems.findIndex(m => m.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: "Item not found" });
  
  const rating = req.body.rating || 5;
  const currentTotal = db.menuItems[idx].rating * db.menuItems[idx].reviewCount;
  const newCount = db.menuItems[idx].reviewCount + 1;
  const newAvg = Number(((currentTotal + rating) / newCount).toFixed(1));
  
  db.menuItems[idx].rating = newAvg;
  db.menuItems[idx].reviewCount = newCount;
  saveDB(db);
  res.json(db.menuItems[idx]);
});

// ─── CHAT ROUTE ───────────────────────────────────────────────────────────────

app.get("/api/chat", (req, res) => {
  const db = getDB();
  res.json(db.chatMessages);
});

app.post("/api/chat", [
  body("text").isString().trim().isLength({ min: 1, max: 1000 }).withMessage("Message must be between 1 and 1000 characters."),
  body("sender").optional().isIn(["customer", "vendor"]).withMessage("Sender must be customer or vendor."),
  body("name").optional().isString().trim().notEmpty().withMessage("Name must be text.")
], validateRequest, (req, res) => {
  const db = getDB();
  const msg = {
    id: db.chatMessages.length + 1,
    sender: req.body.sender || "customer",
    name: req.body.name || "Runner",
    text: req.body.text,
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
  };
  db.chatMessages.push(msg);
  saveDB(db);

  // Auto vendor response simulation if sent by customer
  if (msg.sender === "customer") {
    setTimeout(() => {
      const freshDb = getDB();
      freshDb.chatMessages.push({
        id: freshDb.chatMessages.length + 1,
        sender: "vendor",
        name: "RefuelHub Crew 🚚",
        text: `Thanks ${msg.name}! Got your message: "${msg.text}". We are active on location and ready to serve!`,
        time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
      });
      saveDB(freshDb);
    }, 1200);
  }

  res.status(201).json(msg);
});

// ─── ANALYTICS ROUTE ──────────────────────────────────────────────────────────

app.get("/api/analytics", (req, res) => {
  const db = getDB();
  const totalRevenue = db.orders.reduce((sum, o) => sum + (o.total || 0), 0);
  const avgMarginPercent = 42;
  const totalSpoilageCost = db.spoilageLogs.reduce((s, l) => s + l.cost, 0);

  res.json({
    unitEconomics: {
      initialInvestment: 800000,
      monthlyTarget: 60000,
      currentMonthlyRevenue: totalRevenue * 10,
      breakEvenTransactionsPerMonth: 320,
      avgOrderValue: Math.round(totalRevenue / (db.orders.length || 1)),
      grossMargin: `${avgMarginPercent}%`,
      spoilageLossThisMonth: totalSpoilageCost,
      coldChainCompliance: "99.4%"
    },
    conversionByStop: [
      { stop: "Cubbon Park Main Gate", footfall: 180, orders: 42, conversion: "23.3%", revenue: 8400 },
      { stop: "Kanteerava Stadium Track", footfall: 150, orders: 31, conversion: "20.6%", revenue: 6200 },
      { stop: "Indiranagar 100ft Road", footfall: 95, orders: 19, conversion: "20.0%", revenue: 3800 },
      { stop: "HSR Layout Sector 1", footfall: 110, orders: 24, conversion: "21.8%", revenue: 4900 }
    ],
    spoilageLogs: db.spoilageLogs
  });
});

// ─── STATS ROUTE ─────────────────────────────────────────────────────────────

app.get("/api/stats", (req, res) => {
  const db = getDB();
  const today = new Date().toISOString().split("T")[0];
  const todayOrders = db.orders.filter((o) => o.date === today);
  const todayRevenue = todayOrders.reduce((sum, o) => sum + (o.total || 0), 0);
  const preordersCount = db.orders.filter(o => o.type === "preorder").length;

  res.json({
    totalOrders: db.orders.length,
    totalMembers: db.members.length,
    totalPartners: db.partners.length,
    todayOrders: todayOrders.length,
    preordersCount,
    todayRevenue,
    activeMembers: db.members.filter((m) => m.status === "active").length,
    activeLocation: db.location.activeStopName,
    weatherCondition: db.location.weatherCondition,
    fridgeTemperature: db.location.coldChainTemp
  });
});

app.use((error, req, res, next) => {
  console.error(`${req.method} ${req.path}`, error.message);
  if (res.headersSent) return next(error);
  res.status(error.status || 500).json({ error: "An unexpected server error occurred." });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚚 RefuelHub API running on http://localhost:${PORT}`));
