const express = require("express");
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");
const { getDB, saveDB } = require("./db");

const app = express();
app.use(cors());
app.use(express.json());

let data = getDB();
let location = data.location;
let users = data.users;
let routeStops = data.routeStops;
let menuItems = data.menuItems;
let orders = data.orders;
let members = data.members;
let partners = data.partners;
let chatMessages = data.chatMessages;
let spoilageLogs = data.spoilageLogs;

function persist() {
  saveDB({ location, users, routeStops, menuItems, orders, members, partners, chatMessages, spoilageLogs });
}

function publicUser(user) {
  if (!user) return null;
  const safe = { ...user };
  delete safe.password;
  delete safe.passwordHash;
  return safe;
}

app.get("/api/health", (req, res) => res.json({ status: "ok", service: "RefuelHub API" }));

app.post("/api/auth/register", (req, res) => {
  const { name, email, password, phone } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email and password are required" });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address" });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  }
  if (users.some(user => (user.email || "").toLowerCase() === email.toLowerCase())) {
    return res.status(409).json({ error: "An account with this email already exists" });
  }
  const user = { id: uuidv4(), name: name.trim(), email: email.toLowerCase(), passwordHash: password, phone: phone || "", role: "customer" };
  users.push(user);
  persist();
  res.status(201).json({ token: `demo-token-${user.id}`, user: publicUser(user) });
});

app.post("/api/auth/login", (req, res) => {
  const email = String(req.body.email || req.body.username || "").toLowerCase();
  const password = req.body.password;
  const user = users.find(entry =>
    (entry.email || "").toLowerCase() === email &&
    (entry.passwordHash === password || entry.password === password)
  );
  if (!user) return res.status(401).json({ error: "Invalid email or password" });
  res.json({ token: `demo-token-${user.id}`, user: publicUser(user) });
});

app.get("/api/location", (req, res) => res.json({ location, routes: routeStops }));

app.patch("/api/location", (req, res) => {
  location = { ...location, ...req.body, lastUpdated: new Date().toISOString() };
  if (req.body.activeStopId) {
    routeStops = routeStops.map(stop => ({ ...stop, active: stop.id === req.body.activeStopId }));
  }
  persist();
  res.json({ success: true, location });
});

app.post("/api/location/simulate", (req, res) => {
  const currentIndex = routeStops.findIndex(stop => stop.id === location.activeStopId);
  const nextIndex = (currentIndex + 1) % routeStops.length;
  const nextStop = routeStops[nextIndex];
  routeStops = routeStops.map((stop, index) => ({ ...stop, active: index === nextIndex }));
  location = {
    ...location,
    lat: nextStop.lat,
    lng: nextStop.lng,
    activeStopId: nextStop.id,
    activeStopName: nextStop.name,
    status: nextIndex % 2 === 0 ? "Serving" : "In Transit",
    speed: nextIndex % 2 === 0 ? "0 km/h" : "28 km/h",
    lastUpdated: new Date().toISOString()
  };
  persist();
  res.json({ success: true, location, nextStop });
});

app.get("/api/orders", (req, res) => {
  let result = orders;
  if (req.query.date) result = result.filter(order => order.date === req.query.date);
  if (req.query.customerName) {
    result = result.filter(order =>
      String(order.customerName || "").toLowerCase() === String(req.query.customerName).toLowerCase()
    );
  }
  res.json(result);
});

app.post("/api/orders", (req, res) => {
  if (!req.body.customerName || !Array.isArray(req.body.items) || req.body.items.length === 0) {
    return res.status(400).json({ error: "Customer name and at least one item are required" });
  }
  const total = Number(req.body.total);
  if (!Number.isFinite(total) || total <= 0) {
    return res.status(400).json({ error: "A valid order total is required" });
  }
  const order = {
    id: uuidv4(),
    ...req.body,
    total,
    date: req.body.date || new Date().toISOString().split("T")[0],
    time: req.body.time || new Date().toTimeString().slice(0, 5),
    status: req.body.status || "pending",
    paymentMethod: req.body.paymentMethod || "UPI",
    paymentStatus: req.body.paymentStatus || "paid",
    isGroupOrder: Boolean(req.body.isGroupOrder),
    loyaltyPointsEarned: Math.round(total * 0.1)
  };
  orders.unshift(order);
  persist();
  res.status(201).json(order);
});

app.patch("/api/orders/:id", (req, res) => {
  const index = orders.findIndex(order => order.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Order not found" });
  orders[index] = { ...orders[index], ...req.body };
  persist();
  res.json(orders[index]);
});

app.delete("/api/orders/:id", (req, res) => {
  const exists = orders.some(order => order.id === req.params.id);
  if (!exists) return res.status(404).json({ error: "Order not found" });
  orders = orders.filter(order => order.id !== req.params.id);
  persist();
  res.json({ success: true });
});

app.post("/api/payments/create-order", (req, res) => {
  const amount = Number(req.body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "A valid payment amount is required" });
  }
  res.status(201).json({
    razorpayOrderId: `order_${uuidv4().replace(/-/g, "").slice(0, 16)}`,
    amount,
    currency: "INR",
    status: "created"
  });
});

app.post("/api/payments/verify", (req, res) => {
  if (!req.body.razorpayOrderId) return res.status(400).json({ error: "Payment order is required" });
  res.json({
    success: true,
    transactionId: `txn_${uuidv4().replace(/-/g, "").slice(0, 16)}`,
    paymentStatus: "paid",
    paymentMethod: req.body.paymentMethod || "Razorpay UPI"
  });
});

app.get("/api/members", (req, res) => res.json(members));

app.post("/api/members", (req, res) => {
  if (!req.body.name) return res.status(400).json({ error: "Member name is required" });
  const member = {
    id: uuidv4(),
    ...req.body,
    joinDate: new Date().toISOString().split("T")[0],
    nextBillingDate: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
    status: "active",
    totalOrders: 0,
    streakCount: 1,
    loyaltyPoints: 50,
    freeRewardsAvailable: 0,
    referralCode: `${String(req.body.name).split(" ")[0].toUpperCase()}-REFUEL`
  };
  members.unshift(member);
  persist();
  res.status(201).json(member);
});

app.post("/api/members/:id/streak", (req, res) => {
  const index = members.findIndex(member => member.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Member not found" });
  const member = members[index];
  const streakCount = (member.streakCount || 0) + 1;
  members[index] = {
    ...member,
    streakCount,
    loyaltyPoints: (member.loyaltyPoints || 0) + 25,
    freeRewardsAvailable: (member.freeRewardsAvailable || 0) + (streakCount % 5 === 0 ? 1 : 0)
  };
  persist();
  res.json(members[index]);
});

app.patch("/api/members/:id", (req, res) => {
  const index = members.findIndex(member => member.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Member not found" });
  members[index] = { ...members[index], ...req.body };
  persist();
  res.json(members[index]);
});

app.delete("/api/members/:id", (req, res) => {
  if (!members.some(member => member.id === req.params.id)) return res.status(404).json({ error: "Member not found" });
  members = members.filter(member => member.id !== req.params.id);
  persist();
  res.json({ success: true });
});

app.get("/api/partners", (req, res) => res.json(partners));

app.post("/api/partners", (req, res) => {
  if (!req.body.name) return res.status(400).json({ error: "Partner name is required" });
  const partner = { id: uuidv4(), ...req.body };
  partners.unshift(partner);
  persist();
  res.status(201).json(partner);
});

app.patch("/api/partners/:id", (req, res) => {
  const index = partners.findIndex(partner => partner.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Partner not found" });
  partners[index] = { ...partners[index], ...req.body };
  persist();
  res.json(partners[index]);
});

app.delete("/api/partners/:id", (req, res) => {
  if (!partners.some(partner => partner.id === req.params.id)) return res.status(404).json({ error: "Partner not found" });
  partners = partners.filter(partner => partner.id !== req.params.id);
  persist();
  res.json({ success: true });
});

app.get("/api/menu", (req, res) => res.json(menuItems));

app.post("/api/menu/:id/rate", (req, res) => {
  const index = menuItems.findIndex(item => String(item.id) === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Menu item not found" });
  const rating = Number(req.body.rating);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: "Rating must be between 1 and 5" });
  const item = menuItems[index];
  const reviewCount = (item.reviewCount || 0) + 1;
  item.rating = Number(((((item.rating || 0) * (reviewCount - 1)) + rating) / reviewCount).toFixed(1));
  item.reviewCount = reviewCount;
  persist();
  res.json(item);
});

app.get("/api/chat", (req, res) => res.json(chatMessages));

app.post("/api/chat", (req, res) => {
  if (!req.body.text) return res.status(400).json({ error: "Message text is required" });
  const message = {
    id: chatMessages.length + 1,
    sender: req.body.sender || "customer",
    name: req.body.name || "Runner",
    text: req.body.text,
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
  };
  chatMessages.push(message);
  persist();
  res.status(201).json(message);
});

app.get("/api/analytics", (req, res) => {
  const totalRevenue = orders.reduce((sum, order) => sum + (order.total || 0), 0);
  const totalSpoilageCost = spoilageLogs.reduce((sum, log) => sum + log.cost, 0);
  res.json({
    unitEconomics: {
      initialInvestment: 800000,
      monthlyTarget: 60000,
      currentMonthlyRevenue: totalRevenue * 10,
      breakEvenTransactionsPerMonth: 320,
      avgOrderValue: Math.round(totalRevenue / (orders.length || 1)),
      grossMargin: "42%",
      spoilageLossThisMonth: totalSpoilageCost,
      coldChainCompliance: "99.4%"
    },
    conversionByStop: [
      { stop: "Cubbon Park Main Gate", footfall: 180, orders: 42, conversion: "23.3%", revenue: 8400 },
      { stop: "Kanteerava Stadium Track", footfall: 150, orders: 31, conversion: "20.6%", revenue: 6200 },
      { stop: "Indiranagar 100ft Road", footfall: 95, orders: 19, conversion: "20.0%", revenue: 3800 },
      { stop: "HSR Layout Sector 1", footfall: 110, orders: 24, conversion: "21.8%", revenue: 4900 }
    ],
    spoilageLogs
  });
});

app.get("/api/stats", (req, res) => {
  const today = new Date().toISOString().split("T")[0];
  const todayOrders = orders.filter(order => order.date === today);
  res.json({
    totalOrders: orders.length,
    totalMembers: members.length,
    totalPartners: partners.length,
    todayOrders: todayOrders.length,
    preordersCount: orders.filter(order => order.type === "preorder").length,
    todayRevenue: todayOrders.reduce((sum, order) => sum + (order.total || 0), 0),
    activeMembers: members.filter(member => member.status === "active").length,
    activeLocation: location.activeStopName,
    weatherCondition: location.weatherCondition,
    fridgeTemperature: location.coldChainTemp
  });
});

const PORT = Number(process.env.PORT) || 5000;
app.listen(PORT, () => console.log(`RefuelHub API running on http://localhost:${PORT}`));
