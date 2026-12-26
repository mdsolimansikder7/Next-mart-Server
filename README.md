<div align="center">

# ⚙️ Nextmart Server

**REST API for a multi-vendor digital product marketplace**

### 🌐 [Live API](https://next-mart-server-phi.vercel.app/) · 🖥️ [Live Website](https://next-mart-eta.vercel.app/) · 📦 [Frontend Repo](https://github.com/mdsolimansikder7/Next-mart)

</div>

## ✨ Features

- 🔐 JWT, Better Auth session and Google OAuth authentication
- 👥 Role-based access for Buyer, Seller and Admin
- 🔍 Product search, filtering, sorting and pagination
- 💳 Stripe Checkout with webhook verification
- 📥 Signed, time-limited download links
- ⭐ Reviews from verified buyers only
- 📊 Analytics with MongoDB aggregation
- 🤖 AI product recommendation (Gemini or OpenAI)
- 🛡️ Helmet, CORS, rate limiting and Zod validation

## 🧰 Tech Stack

Node.js, Express.js, MongoDB (Mongoose), Stripe, Jose (JWT), Zod, Multer

## 🚀 Getting Started

```bash
git clone https://github.com/mdsolimansikder7/Next-mart-Server.git
cd Next-mart-Server
npm install
cp .env.example .env    # then fill in your values
npm run seed            # default categories and admin account
npm run dev
```

The server runs on `http://localhost:5000`. Check it at `/api/health`.

## 🔑 Environment Variables

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=your_mongodb_uri
CLIENT_URL=http://localhost:3000
AUTH_SECRET=your_long_random_secret
STRIPE_SECRET_KEY=your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=your_stripe_webhook_secret
AI_API_KEY=your_ai_api_key
AI_PROVIDER=auto
AI_MODEL=gemini-3.5-flash-lite
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_SECRET_ID=your_google_client_secret
```

See `.env.example` for optional settings.

## 📁 Project Structure

```
src/
├── config/        # Database, env and Stripe setup
├── middlewares/   # Errors, rate limit and validation
├── modules/       # Feature modules (routes, controllers, services)
├── scripts/       # Database seed
├── utils/         # Helpers
├── app.js
└── server.js
```

## 🔌 Main API Endpoints

| Base Path | Purpose |
| --- | --- |
| `/api/auth` | Login, Google OAuth, current user |
| `/api/products` | Public product catalog |
| `/api/categories` | Categories |
| `/api/users` | Profile, wishlist, seller application |
| `/api/payments` | Checkout and Stripe webhook |
| `/api/orders` | Orders and downloads |
| `/api/reviews` | Product reviews |
| `/api/seller` | Seller products, sales and earnings |
| `/api/admin` | Platform management |
| `/api/analytics` | Dashboard statistics |
| `/api/ai/recommend` | AI recommendations |

## ⚠️ Deployment Note

On Vercel, uploaded files are saved in temporary storage and can be lost at any time. Use cloud storage (such as Cloudinary or Amazon S3) for permanent files.

## 👨‍💻 Author

**Md. Soliman Sikder** · [GitHub](https://github.com/mdsolimansikder7) · [LinkedIn](https://www.linkedin.com/in/md-soliman-sikder-b17887237)
