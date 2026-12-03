# QueueWise — Waiting-Time and Service-Flow Management Platform

QueueWise is a full-stack MERN (MongoDB, Express.js, React + TypeScript, Node.js) platform that connects public visitors with real-time queue lengths, counter availability, wait-time range estimates, and recommended visit hours, while giving floor staff a sub-3-click queue console and administrators peak-hour & utilization analytics.

## Project Structure

- `backend/` — Express.js REST API, Mongoose models, JWT + bcrypt authentication, 4-tier RBAC middleware, waiting-time estimation engine, analytics aggregation, and seed script.
- `frontend/` — React + TypeScript + Vite + Tailwind CSS (slate/teal UI) with role-based dashboards (`PUBLIC_USER`, `STAFF`, `ORGANIZATION_ADMIN`, `SUPER_ADMIN`).

## Quick Start

### 1. Backend
```bash
cd backend
npm install
npm run dev
```
By default, `backend/.env` connects to `MONGO_URI=mongodb://127.0.0.1:27017/queuewise`. If local MongoDB is not running in development, the server automatically falls back to `mongodb-memory-server` and seeds sample data on boot.

To seed an external or local MongoDB instance manually:
```bash
cd backend
npm run seed
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api` requests to `http://localhost:5000`.

### 3. Run Backend Tests
```bash
cd backend
npm test
```

## Demo Accounts (Password: `Password123!`)
- **Super Admin**: `superadmin@queuewise.io`
- **Organization Admin (Clinic)**: `admin.clinic@queuewise.io`
- **Staff (Clinic)**: `staff.clinic@queuewise.io`
- **Staff (Bank)**: `staff.bank@queuewise.io`
- **Public Visitor**: `visitor@queuewise.io`
