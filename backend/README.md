# Vastraa Backend — Node.js, Express & MongoDB REST API

> **Month 3: Backend Development & Full-Stack API Integration**  
> RESTful backend architecture powering **Vastraa — Luxury Indian Ethnic Wear**, with Mongoose ODM, JWT Role-Based Access Control, Integer-Paise Monetary Math, Atomic Inventory Updates, Payment Simulation, Swagger OpenAPI Docs, and Jest/Supertest Coverage.

---

## 📁 Backend Directory Structure

```text
backend/
├── src/
│   ├── config/
│   │   ├── db.js              # Mongoose MongoDB Atlas connection
│   │   ├── env.js             # Environment configuration loader
│   │   └── swagger.js         # OpenAPI 3.0 specification (/api-docs)
│   ├── models/
│   │   ├── User.js            # Customer & Admin accounts + bcrypt hashing
│   │   ├── Product.js         # Ethnic couture catalogue + integer paise & stock sync
│   │   ├── Cart.js            # User-scoped shopping bag & promo voucher
│   │   ├── Order.js           # Order snapshots, 5-stage milestones & tracking
│   │   └── Payment.js         # COD & simulated online payment records
│   ├── controllers/           # Auth, Product, Cart, Order, Payment, Admin handlers
│   ├── routes/                # Express route definitions with JWT & RBAC guards
│   ├── middleware/            # JWT protect/requireAdmin, sanitization, rate limiters, error handler
│   ├── services/              # Pricing engine, Cart merge, Atomic order/stock service
│   ├── validators/            # express-validator request schemas
│   ├── utils/                 # ApiError, asyncHandler, sanitize, 17 seed products
│   ├── app.js                 # Express app (Helmet, CORS, Rate Limit, Swagger, Routes)
│   └── server.js              # Server entrypoint
├── scripts/
│   └── seed.js                # Idempotent database seeder
├── docs/
│   ├── openapi.json           # Exported OpenAPI 3.0 spec
│   └── vastraa-postman-collection.json
├── tests/                     # Jest & Supertest integration test suites (6 suites, 13 tests)
├── .env.example               # Template environment configuration
├── jest.config.js
└── package.json
```

---

## ⚙️ Setup & Running Locally

### 1. Install Dependencies
```bash
cd backend
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your credentials:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://vastraa_admin:<db_password>@cluster0.0vqeeps.mongodb.net/vastraa?retryWrites=true&w=majority&appName=Cluster0
JWT_SECRET=your_long_random_secret_key
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:3000,http://127.0.0.1:3000
ADMIN_NAME=Vastraa Atelier Director
ADMIN_EMAIL=admin@vastraa.in
ADMIN_PASSWORD=VastraaAdmin@2026
```

> **MongoDB Atlas Note**: Ensure your current IP address (or `0.0.0.0/0` for development) is whitelisted in **MongoDB Atlas → Security → Network Access**.

### 3. Seed Initial Data (Idempotent)
Seeds all **17 Vastraa ensembles**, initial **Admin account** (`admin@vastraa.in` / `VastraaAdmin@2026`), demo customer (`ananya.sharma@example.com` / `VastraaPatron@2026`), and sample order `VAS-2026-8841`:
```bash
npm run seed
```

### 4. Start the Backend API Server
```bash
npm run dev      # Auto-reload with nodemon
# or
npm start        # Production mode
```

API Health Check: `http://localhost:5000/api/health`  
Swagger Docs: `http://localhost:5000/api-docs`

---

## 🧪 Automated Testing (Jest & Supertest)
Tests run against an isolated in-memory MongoDB server (`mongodb-memory-server`), protecting live Atlas data:
```bash
npm test
```

---

## ☁️ Cloud Deployment Guide (Render / Railway / Fly.io)
1. Push repository (`vastraa/`) to GitHub.
2. Create a Web Service pointing to `backend/` as the root directory.
3. Build Command: `npm install`
4. Start Command: `npm start`
5. Set environment variables (`MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGIN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`).
6. Run `npm run seed` once via the platform shell to initialize the catalogue and admin account.
