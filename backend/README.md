## Food Expense Tracker Backend

This service powers the multi-platform food expense tracker. It exposes REST endpoints for ingesting orders, aggregating spend, and serving analytics to the dashboard and browser extension.

### 1. MongoDB Atlas Setup
1. Create a [MongoDB Atlas](https://www.mongodb.com/atlas/database) account (free tier works).
2. Provision a cluster and database user with read/write permissions.
3. Allow your development IP in the Network Access tab (or `0.0.0.0/0` temporarily).
4. Copy the SRV connection string for use in `.env`.

### 2. Environment Configuration
Duplicate `.env.example` as `.env` and update the values:
```
MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/foodExpenseDB
PORT=5000
NODE_ENV=development
JWT_SECRET=super-secret-token
CLIENT_URL=http://localhost:3000
```
You can provide multiple comma-separated URLs in `CLIENT_URL` to support several frontends during development.

### 3. Installation & Scripts
```
cd backend
npm install
npm run dev   # nodemon
npm start     # production server
```

### 4. API Endpoints
| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/health` | Health probe |
| GET | `/api` | API metadata |
| GET | `/api/users/stats?userId=` | Aggregated totals or detailed per-user stats |
| GET | `/api/orders/stats?userId=` | Order volume, spend, and average order value |
| POST | `/api/orders` | Ingest a new order payload |
| GET | `/api/analytics/spending-trends?userId=&period=` | Monthly spend trend |
| GET | `/api/analytics/platform-spending?userId=` | Spend grouped by platform |
| GET | `/api/analytics/top-restaurants?userId=&limit=` | Favorite restaurants |

All `userId` parameters expect valid MongoDB ObjectIds.

### 5. Testing
- Run `npm run dev` and verify `/health`.
- Use Postman/Thunder Client/curl to hit the analytics endpoints (they require `userId`).
- For automated coverage, plug in Jest + Supertest against the routes (not bundled yet).

### 6. Sample Order JSON
```
{
  "user": "665f0c2d88bf2a0f9b7f1234",
  "platform": "swiggy",
  "platformOrderId": "SW-ORDER-98231",
  "restaurant": {
    "name": "Bombay Bistro",
    "address": "123 MG Road, Bengaluru",
    "cuisine": "North Indian",
    "rating": 4.5
  },
  "items": [
    {
      "name": "Paneer Tikka",
      "quantity": 1,
      "price": 320,
      "category": "Starter",
      "customizations": ["Extra spice"],
      "isVeg": true
    },
    {
      "name": "Butter Naan",
      "quantity": 3,
      "price": 70,
      "category": "Bread",
      "isVeg": true
    }
  ],
  "pricing": {
    "itemTotal": 530,
    "deliveryFee": 35,
    "platformFee": 10,
    "gst": 36,
    "discount": 50,
    "totalAmount": 561
  },
  "payment": {
    "method": "upi",
    "status": "paid",
    "transactionId": "TXN-123456",
    "gateway": "Razorpay"
  },
  "delivery": {
    "address": "Flat 404, Green Acres, Bengaluru",
    "coordinates": { "lat": 12.9716, "lng": 77.5946 },
    "deliveryTime": "2024-10-10T19:05:00.000Z",
    "deliveryPartner": "Swiggy Genie"
  }
}
```

Replace `user` with a valid User `_id` from your database before posting to `/api/orders`.

