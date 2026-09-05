# 🚚 RefuelHub – Mobile Food Truck Management App

**"Fueling Athletes, One Stop at a Time"**

A full-stack web app for managing your RefuelHub food truck operations.

---

## Features

- **Dashboard** – Live stats: today's orders, revenue, active members, partners
- **Orders + Calendar** – Create orders, view any day on a visual calendar, update status
- **Members** – Add/manage subscribers with weekly or monthly plans; call/WhatsApp/email directly
- **Partners** – Manage run clubs, nutrition brands, event organizers; one-click contact

---

## Setup

### Requirements
- Node.js (v16+)
- npm

### Step 1 – Install dependencies

Open **two terminals** in VS Code.

**Terminal 1 – Backend:**
```bash
cd backend
npm install
node server.js
```
Backend runs at: `http://localhost:5000`

**Terminal 2 – Frontend:**
```bash
cd frontend
npm install
npm start
```
Frontend opens at: `http://localhost:3000`

---

## Project Structure

```
refuelhub/
├── backend/
│   ├── server.js        ← Express API (all routes)
│   └── package.json
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── App.js              ← Main app + navigation
│   │   ├── index.js
│   │   ├── pages/
│   │   │   ├── Dashboard.js
│   │   │   ├── Orders.js       ← Calendar view + orders
│   │   │   ├── Members.js      ← Subscriber management
│   │   │   └── Partners.js     ← Business partner contacts
│   │   └── styles/
│   │       ├── global.css
│   │       └── app.css
│   └── package.json
└── README.md
```

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/orders?date=YYYY-MM-DD | Get orders (optionally by date) |
| POST | /api/orders | Create new order |
| PATCH | /api/orders/:id | Update order status |
| DELETE | /api/orders/:id | Delete order |
| GET | /api/members | Get all members |
| POST | /api/members | Add new member |
| PATCH | /api/members/:id | Update member |
| DELETE | /api/members/:id | Remove member |
| GET | /api/partners | Get all partners |
| POST | /api/partners | Add partner |
| PATCH | /api/partners/:id | Edit partner |
| DELETE | /api/partners/:id | Remove partner |
| GET | /api/stats | Dashboard statistics |

> **Note:** Data is stored in-memory and resets on server restart. To persist data, replace the in-memory arrays in `server.js` with a database like SQLite or MongoDB.

---

Made for **Team Refuel-Hub** | Christ University | 4BTCSE (IT)
