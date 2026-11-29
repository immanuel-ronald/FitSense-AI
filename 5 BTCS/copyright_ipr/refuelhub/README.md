# Refuel Hub

Refuel Hub is a full-stack mobile sports nutrition platform for coordinating a moving refuel truck, customer pre-orders, athlete memberships, run-club partners and crew operations across Bengaluru fitness hubs.

## Problem

Runners and fitness communities often need reliable recovery nutrition immediately after training, while mobile vendors need live control over route stops, orders and inventory.

## Solution

Refuel Hub connects:

- customers browsing a nutrition menu and placing pickup orders;
- crew members managing route stops and order statuses;
- members and run clubs coordinating preferred stops and rewards;
- administrators reviewing operational activity and unit economics.

## How It Works

1. A customer chooses an active Refuel Hub pickup stop.
2. The customer pre-orders from the nutrition menu.
3. The payment and order are recorded by the API.
4. Crew members update order and live-location status.
5. Customers track their orders and active stop.

## Implemented Features

- Landing page and responsive customer/vendor entry points
- Customer and crew authentication
- Persistent SQLite-backed API data
- Nutrition menu with categories and ratings
- Pickup order creation and status management
- Customer order history and live stop view
- Calendar-based crew order management
- Members, streaks and run-club partner management
- Live route simulation and vehicle status controls
- Crew chat
- Operational analytics and an interactive unit-economics calculator
- Payment flow simulator for demonstration environments

## User Roles

| Role | Capabilities |
|---|---|
| Customer | Browse menu, sign in/register, place pre-orders, view order history and live stop |
| Vendor/Crew | Manage location, route stops, orders, members, partners, chat and analytics |
| Administrator | Uses the crew console for operational administration |

## Technology Stack

- React 18 and Create React App
- Express.js
- Node.js 22
- SQLite through `node:sqlite`
- Docker and Docker Compose
- nginx for production frontend serving

## System Architecture

```text
Browser / React SPA
        |
        | /api requests
        v
Nginx reverse proxy (production) --> Express API --> SQLite database
                                  |
                                  --> Seed data in db.json
```

For local development, the React proxy forwards `/api` requests to `http://localhost:5000`.

## Project Structure

```text
refuelhub/
├── backend/
│   ├── server.js       Express API and route handlers
│   ├── db.js           SQLite initialization and persistence
│   ├── db.json         Seed data
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── pages/      Landing and application screens
│   │   ├── components/ Shared dialogs and payment UI
│   │   ├── context/    Authentication state
│   │   └── styles/     Global, dashboard and login styling
│   └── nginx.conf
├── docker-compose.yml
└── README.md
```

## Installation

### Requirements

- Node.js 22+
- npm
- Docker and Docker Compose (optional)

### Backend

```bash
cd backend
npm install
cp .env.example .env
npm start
```

The backend runs on `http://localhost:5000`.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm start
```

The frontend runs on `http://localhost:3000`.

## Environment Configuration

### Backend

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | Express API port | `5000` |
| `JWT_SECRET` | Reserved application secret | Replace in deployment |
| `ADMIN_USERNAME` | Seed administrator username | `admin` |
| `ADMIN_EMAIL` | Seed administrator email | `admin@refuelhub.local` |
| `ADMIN_PASSWORD` | Seed administrator password | Set a strong value |

No real credentials are required for local demo use.

### Frontend

| Variable | Purpose | Default |
|---|---|---|
| `REACT_APP_API_URL` | API base URL | `/api` |
| `PORT` | CRA development port | `3000` |

## Docker

```bash
docker compose up --build
```

The frontend is available on port `3000`; the API is available on port `5000`.

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | API health |
| POST | `/api/auth/register` | Register a customer |
| POST | `/api/auth/login` | Log in |
| GET/PATCH | `/api/location` | Read/update live location |
| POST | `/api/location/simulate` | Move to the next route stop |
| GET/POST | `/api/orders` | Read/create orders |
| PATCH/DELETE | `/api/orders/:id` | Update/delete an order |
| POST | `/api/payments/create-order` | Create a demonstration payment order |
| POST | `/api/payments/verify` | Verify a demonstration payment |
| GET/POST/PATCH/DELETE | `/api/members` | Member operations |
| GET/POST/PATCH/DELETE | `/api/partners` | Partner operations |
| GET | `/api/menu` | Nutrition menu |
| POST | `/api/menu/:id/rate` | Rate a menu item |
| GET/POST | `/api/chat` | Crew/customer chat |
| GET | `/api/analytics` | Analytics and spoilage data |
| GET | `/api/stats` | Dashboard summary |

## Demo Accounts

For local demonstration:

| Role | Email | Password |
|---|---|---|
| Crew | `crew@refuelhub.com` | `crew123` |
| Runner | `runner@refuelhub.com` | `runner123` |

Change or remove demo credentials before a public deployment.

## Screenshots

Add exported screenshots of the landing page, customer portal and crew dashboard here before the public release.

## Testing

```bash
cd frontend
npm run build

cd ../backend
npm start
curl http://localhost:5000/api/health
```

## Persistence and Payment Limitations

- Orders and operational data persist in `backend/data/refuelhub.db`.
- The payment UI is explicitly a simulation and does not process real Razorpay transactions.
- Live GPS route movement is simulated within the application. No external telemetry provider is required.
- Replace demo authentication and the payment simulation with production services before accepting real customers or payments.

## Future Scope

- Replace demo authentication with a secure identity provider and password hashing
- Integrate a live payment gateway and signature verification
- Add authenticated role-based API authorization
- Integrate real GPS and weather providers
- Add automated tests and CI
- Deploy with TLS and managed persistence
