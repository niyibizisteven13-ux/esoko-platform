<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/53b330d5-d591-4234-8a56-0fbc7548b640

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env` and fill in your actual values
3. Run the app:
   `npm run dev`

## Production Deployment (Render)

### Prerequisites
- Render account
- Firebase project with Firestore enabled
- Stripe account
- Gmail account with App Passwords enabled

### Steps
1. **Prepare your repository:**
   - Ensure `service-account.json` is NOT committed (it's in .gitignore)
   - Copy `.env.example` to `.env` locally for testing

2. **Deploy to Render:**
   - Connect your GitHub repository to Render
   - Create a new Web Service
   - Set build settings:
     - **Runtime:** Node.js
     - **Build Command:** `npm run build`
     - **Start Command:** `npm start`

3. **Configure Environment Variables in Render:**
   Set these in your Render service's Environment settings:
   ```
   NODE_ENV=production
   FIREBASE_SERVICE_ACCOUNT=<your_firebase_service_account_json>
   GEMINI_API_KEY=<your_gemini_api_key>
   APP_URL=https://your-app-name.onrender.com
   SMTP_USER=<your_gmail>
   SMTP_PASS=<your_gmail_app_password>
   STRIPE_SECRET_KEY=<your_stripe_secret_key>
   STRIPE_WEBHOOK_SECRET=<your_stripe_webhook_secret>
   STRIPE_PRICE_ID_PREMIUM=<your_stripe_price_id>
   ```

4. **Firebase Setup:**
   - Enable Firestore in your Firebase project
   - Create a service account and download the JSON key
   - Use the JSON content as the `FIREBASE_SERVICE_ACCOUNT` env var

5. **Stripe Setup:**
   - Create products and prices in Stripe dashboard
   - Set up webhooks pointing to `https://your-app.onrender.com/api/webhook`
   - Copy the webhook secret

6. **Deploy:**
   - Push your changes to GitHub
   - Render will automatically build and deploy

### Security Notes
- Never commit `.env` files or `service-account.json` to version control
- Use environment variables for all secrets in production
- Regularly rotate API keys and service account credentials
