import 'dotenv/config';
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import nodemailer from "nodemailer";
import Stripe from "stripe";
import admin from "firebase-admin";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { logger } from "./src/lib/logger.js";
import rateLimit from 'express-rate-limit';
import compression from 'compression';

// Simple server logger
const serverLogger = {
  info: (message: string, data?: any) => {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[INFO] ${message}`, data || '');
    }
  },
  error: (message: string, data?: any) => {
    console.error(`[ERROR] ${message}`, data || '');
  },
  warn: (message: string, data?: any) => {
    console.warn(`[WARN] ${message}`, data || '');
  }
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let db: admin.firestore.Firestore;

// Initialize Firebase Admin
if (!admin.apps.length) {
  const serviceAccountPath = path.join(process.cwd(), 'service-account.json');
  const credentialsJson = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
  const firebaseServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;

  if (firebaseServiceAccount) {
    try {
      const serviceAccount = JSON.parse(firebaseServiceAccount);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: serviceAccount.project_id,
      });
      serverLogger.info("Firebase Admin initialized via FIREBASE_SERVICE_ACCOUNT env var");
    } catch (err) {
      serverLogger.error("Failed to parse FIREBASE_SERVICE_ACCOUNT:", err);
    }
  } else if (fs.existsSync(serviceAccountPath)) {
    try {
      const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: serviceAccount.project_id,
      });
      serverLogger.info("Firebase Admin initialized via service-account.json");
    } catch (err) {
      serverLogger.error("Failed to load service-account.json:", err);
    }
  } else if (credentialsJson) {
    try {
      const firebaseConfig = JSON.parse(credentialsJson);
      admin.initializeApp({
        credential: admin.credential.cert(firebaseConfig),
        projectId: firebaseConfig.project_id,
      });
      serverLogger.info("Firebase Admin initialized via GOOGLE_APPLICATION_CREDENTIALS_JSON");
    } catch (err) {
      serverLogger.error("Failed to parse GOOGLE_APPLICATION_CREDENTIALS_JSON:", err);
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
      });
    }
  } else {
    const firebaseConfigPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(firebaseConfigPath)) {
      try {
        const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
        admin.initializeApp({
          credential: admin.credential.applicationDefault(),
          projectId: firebaseConfig.projectId,
        });
        serverLogger.info("Firebase Admin initialized via local config file");
      } catch (err) {
        serverLogger.error("Failed to parse firebase-applet-config.json:", err);
        admin.initializeApp({
          credential: admin.credential.applicationDefault(),
        });
      }
    } else {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
      });
      serverLogger.info("Firebase Admin initialized via applicationDefault");
    }
  }
}

// Initialize Firestore with correct database ID if provided
const firebaseConfigPath = path.join(process.cwd(), 'firebase-applet-config.json');
if (fs.existsSync(firebaseConfigPath)) {
  const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
  if (firebaseConfig.firestoreDatabaseId) {
    db = getFirestore(admin.app(), firebaseConfig.firestoreDatabaseId);
    serverLogger.info(`Firestore initialized with database: ${firebaseConfig.firestoreDatabaseId}`);
  } else {
    db = getFirestore();
  }
} else {
  db = getFirestore();
}

// Helper for system logging
const logEvent = async (type: 'INFO' | 'WARN' | 'ERROR' | 'DEBUG' | 'SYSTEM', message: string, metadata: any = {}) => {
  try {
    await db.collection('system_logs').add({
      type,
      message,
      metadata,
      timestamp: FieldValue.serverTimestamp()
    });
  } catch (err) {
    serverLogger.error("Failed to write system log:", err);
  }
};

// Lazy initializers
let transporter: nodemailer.Transporter | null = null;
const createTransporter = async (host: string, port: number, secure: boolean) => {
  const user = process.env.SMTP_USER || "niyibizisteven13@gmail.com";
  const pass = process.env.SMTP_PASS; // User should set dnhl zbyi maqa rsdq in Secrets

  if (!pass) {
    serverLogger.warn("SMTP_PASS is missing. Emails will not be sent.");
  }

  if (!pass) {
    throw new Error(
      'SMTP_PASS is missing. Please set a valid Gmail app password or SMTP credentials in your environment.'
    );
  }

  const transportOptions: any = {
    host,
    port,
    secure,
    auth: {
      user,
      pass,
    },
    connectionTimeout: 10000, // 10 second timeout for connection
    socketTimeout: 10000, // 10 second timeout for socket operations
  };

  if (!secure) {
    transportOptions.requireTLS = true;
    transportOptions.tls = { rejectUnauthorized: false };
  }

  const transport = nodemailer.createTransport(transportOptions);
  
  // Verify with timeout to fail fast on blocked ports
  try {
    await Promise.race([
      transport.verify(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('SMTP verification timeout')), 10000))
    ]);
  } catch (verifyErr) {
    serverLogger.warn(`SMTP verify failed on ${host}:${port}:`, verifyErr);
    throw verifyErr;
  }
  
  return transport;
};

const ensureAdminUserDoc = async (uid: string, email: string) => {
  try {
    const adminDoc = db.collection('admin_users').doc(uid);
    const existing = await adminDoc.get();
    if (!existing.exists) {
      await adminDoc.set({
        email: email.toLowerCase(),
        uid,
        role: 'admin',
        createdAt: FieldValue.serverTimestamp(),
        permissions: ['read', 'write', 'delete'],
        syncedAt: FieldValue.serverTimestamp()
      });
      serverLogger.info(`Created admin_users record for uid ${uid}`);
    }
  } catch (err) {
    serverLogger.warn(`Failed to create admin_users record for uid ${uid}:`, err);
  }
};

const getTransporter = async () => {
  if (transporter) {
    return transporter;
  }

  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const secureEnv = process.env.SMTP_SECURE;
  const defaultPort = parseInt(process.env.SMTP_PORT || "465", 10);
  const portOrder = defaultPort === 465 ? [465, 587] : defaultPort === 587 ? [587, 465] : [defaultPort, 465, 587];
  const errors: any[] = [];

  for (const port of portOrder) {
    const secure = secureEnv ? secureEnv.toLowerCase() === "true" : port === 465;
    try {
      serverLogger.info(`Attempting SMTP connection to ${host}:${port} secure=${secure}`);
      transporter = await createTransporter(host, port, secure);
      serverLogger.info(`SMTP transporter created on ${host}:${port}`);
      return transporter;
    } catch (err) {
      errors.push({ port, error: err });
      serverLogger.warn(`SMTP connection failed on ${host}:${port}.`, err);
      if (port === defaultPort) {
        serverLogger.info(`Trying alternate SMTP port after failure on ${port}.`);
      }
      transporter = null;
    }
  }

  const combinedError = new Error(
    `SMTP connection failed on ports ${portOrder.join(', ')}. Last error: ${errors[errors.length - 1]?.error?.message || 'unknown'}`
  );
  serverLogger.error('Failed to create any SMTP transporter.', { errors });
  throw combinedError;
};

let stripe: Stripe | null = null;
const getStripe = () => {
  if (!stripe) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error("STRIPE_SECRET_KEY is missing. Payments will not work.");
    stripe = new Stripe(key, { apiVersion: '2026-03-25.dahlia' });
  }
  return stripe;
};

async function startServer() {
  // Validate required environment variables
  const alwaysRequired = ['NODE_ENV'];
  const productionRequired = [
    'FIREBASE_SERVICE_ACCOUNT',
    'GEMINI_API_KEY',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'SMTP_USER',
    'SMTP_PASS',
    'APP_URL'
  ];
  const developmentRequired = [
    'GEMINI_API_KEY',
    'APP_URL'
  ];

  const isProduction = process.env.NODE_ENV === 'production';
  const requiredEnvVars = isProduction
    ? [...alwaysRequired, ...productionRequired]
    : [...alwaysRequired, ...developmentRequired];

  const missingVars = requiredEnvVars.filter(key => !process.env[key]);
  if (missingVars.length > 0) {
    serverLogger.error('❌ FATAL: Missing required environment variables:', missingVars.join(', '));
    if (isProduction) {
      process.exit(1);
    } else {
      serverLogger.warn('⚠️  Running in development mode with missing variables. Some features may not work.');
    }
  } else {
    serverLogger.info('✅ All required environment variables are present');
  }

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Rate limiting
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // limit each IP to 5 auth requests per windowMs
    message: 'Too many authentication attempts, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Apply rate limiting only to API routes
  app.use('/api', limiter);
  app.use('/api/auth', authLimiter);
  app.use('/api/admin', authLimiter);

  // Compression middleware
  app.use(compression({ level: 6 }));

  // Caching headers
  app.use((req, res, next) => {
    if (req.url.match(/\.(js|css|woff2?|png|jpg|jpeg|gif|svg)$/)) {
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (req.url === '/index.html') {
      res.set('Cache-Control', 'public, max-age=3600');
    }
    next();
  });

  // Global error handling for unhandled rejections
  process.on('unhandledRejection', (reason, promise) => {
    serverLogger.error('Unhandled Rejection', { promise, reason });
  });

  process.on('uncaughtException', (err) => {
    serverLogger.error('Uncaught Exception:', err);
  });

  // Stripe webhook needs raw body
  app.post("/api/webhook", express.raw({ type: 'application/json' }), async (req, res) => {
    const sig = req.headers['stripe-signature'] as string;
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!sig || !webhookSecret) {
      return res.status(400).send("Webhook Error: Missing signature or secret");
    }

    let event;
    try {
      event = getStripe().webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err: any) {
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.client_reference_id;

      await logEvent('INFO', `Stripe checkout completed for session ${session.id}`, { userId, amount: session.amount_total });

      if (userId) {
        try {
          await db.collection('users').doc(userId).update({
            tier: 'premium',
            upgradedAt: FieldValue.serverTimestamp()
          });

          // Send confirmation email
          const userDoc = await db.collection('users').doc(userId).get();
          const userData = userDoc.data();
          if (userData?.email) {
            const transporter = await getTransporter();
            await transporter.sendMail({
              from: `"ESOKO" <${process.env.SMTP_USER || "niyibizisteven13@gmail.com"}>`,
              to: userData.email,
              subject: 'Account Upgraded to Premium!',
              html: `
                <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 12px;">
                  <h1 style="color: #ea580c;">Welcome to Premium, ${userData.name}!</h1>
                  <p>Your account has been successfully upgraded. You now have full access to all ESOKO features.</p>
                  <p>Enjoy your enhanced trading experience!</p>
                  <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                  <p style="font-size: 12px; color: #666;">This is an automated message from ESOKO.</p>
                </div>
              `
            });
          }
        } catch (error) {
          serverLogger.error("Error updating user tier after payment:", error);
        }
      }
    }

    res.json({ received: true });
  });

  app.use(express.json());

  // Auth middleware
  const authenticate = async (req: any, res: any, next: any) => {
    const token = req.headers.authorization?.split('Bearer ')[1];
    if (!token) return res.status(401).json({ error: "Unauthorized" });
    try {
      req.user = await admin.auth().verifyIdToken(token);
      next();
    } catch {
      res.status(401).json({ error: "Invalid token" });
    }
  };

  const isAdminUser = async (uid: string, email?: string): Promise<boolean> => {
    if (!uid) return false;

    const adminDoc = await db.collection('admin_users').doc(uid).get();
    if (adminDoc.exists) return true;

    if (email) {
      const normalizedEmail = email.toLowerCase();
      const emailQuery = await db.collection('admin_users')
        .where('email', '==', normalizedEmail)
        .limit(1)
        .get();
      if (!emailQuery.empty) return true;

      if (normalizedEmail !== email) {
        const emailQueryRaw = await db.collection('admin_users')
          .where('email', '==', email)
          .limit(1)
          .get();
        if (!emailQueryRaw.empty) return true;
      }
    }

    try {
      const authUser = await admin.auth().getUser(uid);
      if (authUser.customClaims?.admin === true) return true;
    } catch {
      // ignore missing auth user
    }

    const userDoc = await db.collection('users').doc(uid).get();
    if (userDoc.exists) {
      const userData = userDoc.data();
      if (userData?.admin === true || userData?.role?.toString().toLowerCase() === 'admin') {
        return true;
      }
    }

    return false;
  };

  const authenticateAdmin = async (req: any, res: any, next: any) => {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    if (!(await isAdminUser(req.user.uid, req.user.email))) {
      return res.status(403).json({ error: "Forbidden" });
    }
    next();
  };

  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      const line = `[${new Date().toISOString()}] ${req.method} ${req.url} ${res.statusCode} ${duration}ms\n`;
      try {
        fs.appendFileSync(path.join(process.cwd(), 'server_logs.txt'), line);
      } catch (e) {
        serverLogger.error("Failed to write to server_logs.txt:", e);
      }
      serverLogger.info(line.trim());
    });
    next();
  });

  // API routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Welcome Email Route
  app.post("/api/welcome-email", async (req, res) => {
    const { email, name } = req.body;
    serverLogger.info(`Attempting to send welcome email to: ${email}`);
    if (!email) return res.status(400).json({ error: "Email is required" });

    try {
      const info = await (await getTransporter()).sendMail({
        from: `"ESOKO" <${process.env.SMTP_USER || "niyibizisteven13@gmail.com"}>`,
        to: email,
        subject: 'Welcome to ESOKO!',
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 12px;">
            <h1 style="color: #ea580c;">Welcome to ESOKO, ${name || 'Trader'}!</h1>
            <p>Thank you for signing up. We are excited to have you on board.</p>
            <h3 style="color: #333;">How to use the extension:</h3>
            <ol style="line-height: 1.6;">
              <li>Download the extension from the link below.</li>
              <li>Install it in your browser.</li>
              <li>Log in with your ESOKO credentials.</li>
              <li>Start managing your products and sales directly from your browser!</li>
            </ol>
            <div style="margin: 30px 0; text-align: center;">
              <a href="${process.env.APP_URL}/download/extension.zip" style="background: #ea580c; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">Download Extension</a>
            </div>
            <p style="color: #666;">If you have any questions, feel free to reply to this email.</p>
            <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
            <p style="font-size: 12px; color: #999;">© 2026 ESOKO. All rights reserved.</p>
          </div>
        `
      });

      await logEvent('INFO', `Welcome email sent to ${email}`);
      serverLogger.info("Email sent successfully:", info.messageId);
      res.json({ success: true });
    } catch (error: any) {
      await logEvent('ERROR', `Failed to send welcome email to ${email}`, { error: error.message });
      serverLogger.error("SMTP error details:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Password Reset Email Route (Roadmap version)
  app.post("/api/reset-email", async (req, res) => {
    const { email, resetLink } = req.body;
    if (!email || !resetLink) return res.status(400).json({ error: "Missing fields" });
    try {
      const transporter = await getTransporter();
      await transporter.sendMail({
        from: `"ESOKO" <${process.env.SMTP_USER || "niyibizisteven13@gmail.com"}>`,
        to: email,
        subject: 'Reset your ESOKO password',
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 12px;">
            <h1 style="color: #ea580c;">Password Reset</h1>
            <p>Click the link below to reset your password. Link expires in 1 hour.</p>
            <div style="margin: 30px 0; text-align: center;">
              <a href="${resetLink}" style="background: #ea580c; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">Reset Password</a>
            </div>
            <p style="color: #666;">If you didn't request this, you can safely ignore this email.</p>
            <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
            <p style="font-size: 12px; color: #999;">© 2026 ESOKO. All rights reserved.</p>
          </div>
        `
      });
      res.json({ success: true });
    } catch (error: any) {
      serverLogger.error("SMTP error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Password Reset Email Route (Internal version)
  app.post("/api/password-reset", async (req, res) => {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: "Email is required" });

    try {
      // In a real app, you'd generate a secure token and save it in DB
      // For this demo, we'll use Firebase Auth's built-in reset link if possible,
      // but since this is a custom server, we'll simulate the link.
      const resetLink = `${process.env.APP_URL}/reset-password?email=${encodeURIComponent(email)}&token=demo_token_${Date.now()}`;

      const transporter = await getTransporter();
      await transporter.sendMail({
        from: `"ESOKO Support" <${process.env.SMTP_USER || "niyibizisteven13@gmail.com"}>`,
        to: email,
        subject: 'Password Reset Request',
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 12px;">
            <h1 style="color: #ea580c;">Password Reset</h1>
            <p>We received a request to reset your password for your ESOKO account.</p>
            <p>Click the button below to set a new password:</p>
            <div style="margin: 30px 0; text-align: center;">
              <a href="${resetLink}" style="background: #ea580c; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">Reset Password</a>
            </div>
            <p style="color: #666;">If you didn't request this, you can safely ignore this email.</p>
            <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
            <p style="font-size: 12px; color: #999;">© 2026 ESOKO. All rights reserved.</p>
          </div>
        `
      });

      res.json({ success: true });
    } catch (error: any) {
      serverLogger.error("SMTP error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Create Checkout Session
  app.post("/api/create-checkout-session", async (req, res) => {
    const { userId, email } = req.body;
    if (!userId) return res.status(400).json({ error: "User ID is required" });
    
    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      return res.status(400).json({ error: "A valid email is required" });
    }

    const priceId = process.env.STRIPE_PRICE_ID_PREMIUM;
    if (!priceId) {
      console.error("STRIPE_PRICE_ID_PREMIUM is not configured");
      return res.status(500).json({ error: "Premium price ID not configured on server" });
    }

    try {
      const session = await getStripe().checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price: priceId,
            quantity: 1,
          },
        ],
        mode: 'payment',
        success_url: `${process.env.APP_URL}/trader?upgrade=success`,
        cancel_url: `${process.env.APP_URL}/trader?upgrade=cancel`,
        client_reference_id: userId,
        customer_email: email,
      });

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Stripe error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/admin/delete-user", authenticate, authenticateAdmin, async (req: any, res) => {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: "Missing userId" });

    try {
      // Delete from Auth
      await admin.auth().deleteUser(userId);
      // Delete from Firestore
      await db.collection('users').doc(userId).delete();
      
      logger.audit('USER_DELETED', req.user.uid, { targetUserId: userId }, 'admin');
      res.json({ success: true });
    } catch (err: any) {
      console.error("Delete user error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/admin/block-user", authenticate, authenticateAdmin, async (req: any, res) => {
    const { userId, disabled } = req.body;
    if (!userId) return res.status(400).json({ error: "Missing userId" });

    try {
      // Update Auth (disable/enable)
      await admin.auth().updateUser(userId, { disabled });
      // Update Firestore status
      await db.collection('users').doc(userId).update({ 
        status: disabled ? 'blocked' : 'active',
        updatedAt: FieldValue.serverTimestamp()
      });
      
      logger.audit('USER_STATUS_CHANGED', req.user.uid, { 
        targetUserId: userId, 
        action: disabled ? 'blocked' : 'unblocked' 
      }, 'admin');
      res.json({ success: true });
    } catch (err: any) {
      console.error("Block user error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // USSD Simulation Endpoint (Africa's Talking compatible)
  app.post("/api/ussd", async (req, res) => {
    const { sessionId, serviceCode, phoneNumber, text } = req.body;
    // text is "" on first dial, then accumulates user input

    let response = "";
    const input = text ? text.split("*") : [];
    
    if (!text || text === "") {
      response = `CON Welcome to ESOKO\n1. Check my products\n2. View sales\n3. Upgrade to Premium`;
    } else if (text === "1") {
      // Fetch products for this phone number from Firestore
      const snap = await db.collection('users')
        .where('phone', '==', phoneNumber).limit(1).get();
      if (snap.empty) {
        response = `END No account found for ${phoneNumber}`;
      } else {
        response = `END You have products listed on ESOKO.`;
      }
    } else if (text === "2") {
      response = `END Sales feature coming soon.`;
    } else if (text === "3") {
      response = `END Visit ${process.env.APP_URL}/upgrade to upgrade via web.`;
    } else {
      response = `END Invalid option.`;
    }

    res.set("Content-Type", "text/plain");
    res.send(response);
  });

  app.post("/api/admin/request-otp", async (req, res) => {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: "Email is required" });

    const rawEmail = email.trim();
    const normalizedEmail = rawEmail.toLowerCase();
    let isAdmin = false;
    let adminSnap: any = null;

    console.log(`[OTP Request] Email: ${rawEmail} (normalized: ${normalizedEmail})`);
    console.log(`[OTP Request] ADMIN_EMAILS env: ${process.env.ADMIN_EMAILS}`);

    const checkAdminUserDoc = async (docId: string) => {
      const docSnap = await db.collection('admin_users').doc(docId).get();
      if (docSnap.exists) {
        adminSnap = docSnap;
        isAdmin = true;
        serverLogger.info('Admin found in admin_users by doc ID', docId);
        console.log(`[OTP] Found admin by doc ID: ${docId}`);
      }
    };

    const checkUsersCollection = async (emailValue: string) => {
      const userQuery = await db.collection('users')
        .where('email', '==', emailValue)
        .limit(1)
        .get();
      if (!userQuery.empty) {
        const userDoc = userQuery.docs[0];
        const userData = userDoc.data();
        if (userData?.admin === true || userData?.role?.toString().toLowerCase() === 'admin') {
          adminSnap = userDoc;
          isAdmin = true;
          serverLogger.info('Admin found in users collection by email', emailValue);
          console.log(`[OTP] Found admin in users collection: ${emailValue}`);
        }
      }
    };

    // Check admin_users collection by normalized email (doc ID)
    await checkAdminUserDoc(normalizedEmail);
    if (!isAdmin && rawEmail !== normalizedEmail) {
      await checkAdminUserDoc(rawEmail);
    }

    // Check admin_users collection by email field
    if (!isAdmin) {
      const emailQuery = await db.collection('admin_users')
        .where('email', '==', normalizedEmail)
        .limit(1)
        .get();
      if (!emailQuery.empty) {
        adminSnap = emailQuery.docs[0];
        isAdmin = true;
        serverLogger.info('Admin found via admin_users.email normalized', normalizedEmail);
        console.log(`[OTP] Found admin via admin_users.email field (normalized): ${normalizedEmail}`);
      }
    }

    if (!isAdmin && rawEmail !== normalizedEmail) {
      const emailQueryRaw = await db.collection('admin_users')
        .where('email', '==', rawEmail)
        .limit(1)
        .get();
      if (!emailQueryRaw.empty) {
        adminSnap = emailQueryRaw.docs[0];
        isAdmin = true;
        serverLogger.info('Admin found via admin_users.email raw', rawEmail);
        console.log(`[OTP] Found admin via admin_users.email field (raw): ${rawEmail}`);
      }
    }

    let authUser: admin.auth.UserRecord | null = null;
    // Check Firebase Auth custom claims and users collection
    if (!isAdmin) {
      try {
        authUser = await admin.auth().getUserByEmail(normalizedEmail);
        console.log(`[OTP] Firebase Auth user found: ${authUser.uid}`);
        
        if (authUser.customClaims?.admin === true) {
          isAdmin = true;
          serverLogger.info('Admin found via Auth custom claim', authUser.uid);
          console.log(`[OTP] Found admin via Auth custom claim`);
        }

        if (!isAdmin) {
          await checkAdminUserDoc(authUser.uid);
        }

        if (!isAdmin) {
          const userDoc = await db.collection('users').doc(authUser.uid).get();
          const userData = userDoc.data();
          if (userData?.admin === true || userData?.role?.toString().toLowerCase() === 'admin') {
            adminSnap = userDoc;
            isAdmin = true;
            serverLogger.info('Admin found via users doc UID', authUser.uid);
            console.log(`[OTP] Found admin via users.admin or users.role`);
          }
        }
      } catch (authErr: any) {
        console.log(`[OTP] Auth lookup failed: ${authErr.message}`);
        serverLogger.info(`Firebase Auth user lookup failed for OTP request ${normalizedEmail}: ${authErr.message}`);
      }
    }

    // Check users collection by email
    if (!isAdmin) {
      await checkUsersCollection(normalizedEmail);
    }

    if (!isAdmin && rawEmail !== normalizedEmail) {
      await checkUsersCollection(rawEmail);
    }

    // Final fallback: check environment variable
    if (!isAdmin) {
      const envAdminEmails = (process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || '')
        .split(',')
        .map((e: string) => e.trim().toLowerCase())
        .filter(Boolean);
      
      console.log(`[OTP] Checking env admin emails: ${JSON.stringify(envAdminEmails)}`);
      console.log(`[OTP] Normalized email to check: ${normalizedEmail}`);
      
      if (envAdminEmails.includes(normalizedEmail)) {
        isAdmin = true;
        serverLogger.info('Admin email allowed via environment configuration', normalizedEmail);
        console.log(`[OTP] ✅ Found admin via ADMIN_EMAILS env var`);
      }
    }

    if (isAdmin && authUser) {
      await ensureAdminUserDoc(authUser.uid, normalizedEmail);
    }

    if (!isAdmin) {
      console.log(`[OTP] ❌ Unauthorized: ${normalizedEmail}`);
      serverLogger.warn('Unauthorized admin OTP request', normalizedEmail);
      return res.status(403).json({ error: "Unauthorized email" });
    }

    console.log(`[OTP] ✅ Admin authorized: ${normalizedEmail}`);

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    try {
      await db.collection('admin_otps').doc(normalizedEmail).set({
        otp,
        expiresAt,
        createdAt: FieldValue.serverTimestamp()
      });

      const transporter = await getTransporter();
      await transporter.sendMail({
        from: `"ESOKO Security" <${process.env.SMTP_USER || "niyibizisteven13@gmail.com"}>`,
        to: email,
        subject: 'Admin Access OTP',
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 12px;">
            <h1 style="color: #ea580c;">Admin Access Code</h1>
            <p>Use the following One-Time Password (OTP) to access the Admin Control Panel. This code expires in 10 minutes.</p>
            <div style="margin: 30px 0; text-align: center;">
              <span style="font-size: 40px; font-weight: 900; letter-spacing: 10px; color: #ea580c; background: #fff7ed; padding: 10px 30px; border-radius: 12px; border: 2px dashed #fdba74;">${otp}</span>
            </div>
            <p style="color: #666;">If you didn't request this, please secure your account immediately.</p>
            <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
            <p style="font-size: 12px; color: #999;">© 2026 ESOKO. All rights reserved.</p>
          </div>
        `
      });

      res.json({ success: true });
    } catch (err: any) {
      console.error("OTP request error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/admin/verify-otp", async (req, res) => {
    const { email, otp } = req.body;
    if (!email || !otp) return res.status(400).json({ error: "Missing fields" });

    const normalizedEmail = email.trim().toLowerCase();
    try {
      const otpDoc = await db.collection('admin_otps').doc(normalizedEmail).get();
      if (!otpDoc.exists) return res.status(400).json({ error: "No OTP found for this email" });

      const data = otpDoc.data();
      if (data?.otp !== otp) return res.status(400).json({ error: "Invalid OTP" });
      if (Date.now() > data?.expiresAt) return res.status(400).json({ error: "OTP expired" });

      // Clear OTP after use
      await db.collection('admin_otps').doc(normalizedEmail).delete();

      // Try to add user to admin_users collection
      try {
        const authUser = await admin.auth().getUserByEmail(normalizedEmail);
        await ensureAdminUserDoc(authUser.uid, normalizedEmail);
      } catch (authErr: any) {
        console.warn(`[OTP] Could not add user to admin_users (may not exist in Firebase Auth yet): ${authErr.message}`);
        // Continue anyway - user might authenticate later
      }
      
      res.json({ success: true });
    } catch (err: any) {
      console.error("[OTP] Verify OTP error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/admin/bootstrap-admin", authenticate, async (req: any, res) => {
    try {
      const userEmail = req.user.email;
      const userUid = req.user.uid;

      // Check if user is in environment admin list
      const envAdminEmails = (process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || '')
        .split(',')
        .map((e: string) => e.trim().toLowerCase())
        .filter(Boolean);

      if (!envAdminEmails.includes(userEmail.toLowerCase())) {
        return res.status(403).json({ error: "Not authorized for bootstrap" });
      }

      // Add user to admin_users collection
      await db.collection('admin_users').doc(userUid).set({
        email: userEmail,
        uid: userUid,
        role: 'admin',
        createdAt: FieldValue.serverTimestamp(),
        permissions: ['read', 'write', 'delete'],
        bootstrapped: true
      });

      serverLogger.info('Admin user bootstrapped', userEmail, userUid);
      res.json({ success: true, message: "Admin user created successfully" });
    } catch (error: any) {
      serverLogger.error('Bootstrap admin error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Protected Routes
  app.get("/api/me", authenticate, async (req: any, res) => {
    const doc = await db.collection('users').doc(req.user.uid).get();
    res.json(doc.data());
  });

  app.get("/api/admin/users", authenticate, authenticateAdmin, async (req: any, res) => {
    const snap = await db.collection('users').get();
    res.json(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });

  // Admin Control Panel Routes
  app.post("/api/admin/set-admin", authenticate, authenticateAdmin, async (req: any, res) => {
    const { userId, targetUserId } = req.body;
    const id = userId || targetUserId;
    if (!id) return res.status(400).json({ error: "Missing userId" });
    
    await admin.auth().setCustomUserClaims(id, { admin: true });
    await db.collection('users').doc(id).update({ role: 'admin' });
    logger.audit('USER_PROMOTED_TO_ADMIN', req.user.uid, { targetUserId: id }, 'admin');
    res.json({ success: true });
  });

  app.post("/api/admin/upgrade-user", authenticate, authenticateAdmin, async (req: any, res) => {
    const { userId, targetUserId, tier } = req.body;
    const id = userId || targetUserId;
    if (!id) return res.status(400).json({ error: "Missing userId" });

    await db.collection('users').doc(id).update({ tier: tier || 'premium' });
    await logEvent('SYSTEM', `User ${id} upgraded to ${tier || 'premium'} by ${req.user.uid}`);
    res.json({ success: true });
  });

  app.post("/api/admin/update-user", authenticate, authenticateAdmin, async (req: any, res) => {
    const { userId, updates, notify, emailSubject, emailBody } = req.body;
    if (!userId || !updates) return res.status(400).json({ error: "Missing fields" });

    try {
      await db.collection('users').doc(userId).update({
        ...updates,
        updatedAt: FieldValue.serverTimestamp()
      });
      await logEvent('SYSTEM', `User ${userId} updated by ${req.user.uid}`, { updates });

      if (notify) {
        const targetDoc = await db.collection('users').doc(userId).get();
        const targetData = targetDoc.data();
        if (targetData?.email) {
          const transporter = await getTransporter();
          await transporter.sendMail({
            from: `"ESOKO Admin" <${process.env.SMTP_USER || "niyibizisteven13@gmail.com"}>`,
            to: targetData.email,
            subject: emailSubject || 'Account Update - ESOKO',
            html: `
              <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 12px;">
                <h1 style="color: #ea580c;">Account Update</h1>
                <p>Hello ${targetData.name || 'User'},</p>
                <p>${emailBody || 'Your account has been updated by an administrator.'}</p>
                <div style="margin: 20px 0; padding: 15px; background: #f9fafb; border-radius: 8px; border: 1px solid #e5e7eb;">
                  <p style="margin: 0; font-size: 14px; color: #374151;"><strong>Current Status:</strong> ${updates.status || targetData.status || 'Active'}</p>
                  <p style="margin: 5px 0 0 0; font-size: 14px; color: #374151;"><strong>Subscription Tier:</strong> ${updates.tier || targetData.tier || 'Free'}</p>
                </div>
                <p style="color: #666; font-size: 14px;">Log in to your dashboard to see the changes.</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                <p style="font-size: 12px; color: #999;">© 2026 ESOKO. All rights reserved.</p>
              </div>
            `
          });
          await logEvent('INFO', `Admin notification email sent to ${targetData.email}`);
        }
      }
      res.json({ success: true });
    } catch (err: any) {
      console.error("Admin update error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/admin/payments", authenticate, authenticateAdmin, async (req: any, res) => {
    try {
      const sessions = await getStripe().checkout.sessions.list({ limit: 50 });
      res.json({ success: true, sessions: sessions.data });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/admin/broadcast-notification", authenticate, authenticateAdmin, async (req: any, res) => {
    const { message, type, targetRole } = req.body;
    if (!message) return res.status(400).json({ error: "Message is required" });

    try {
      let usersQuery: any = db.collection('users');
      if (targetRole && targetRole !== 'all') {
        usersQuery = usersQuery.where('role', '==', targetRole);
      }
      const usersSnap = await usersQuery.get();
      
      const batch = db.batch();
      usersSnap.docs.forEach((userDoc: any) => {
        const notifRef = db.collection('notifications').doc();
        batch.set(notifRef, {
          userId: userDoc.id,
          message,
          type: type || 'system',
          read: false,
          timestamp: FieldValue.serverTimestamp()
        });
      });
      
      await batch.commit();
      await logEvent('SYSTEM', `Broadcast notification sent by ${req.user.uid}`, { message, targetRole });
      res.json({ success: true, count: usersSnap.size });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/admin/delete-product", authenticate, authenticateAdmin, async (req: any, res) => {
    const { productId } = req.body;
    if (!productId) return res.status(400).json({ error: "Missing productId" });

    try {
      await db.collection('products').doc(productId).delete();
      await logEvent('SYSTEM', `Product ${productId} deleted by admin ${req.user.uid}`);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/admin/update-settings", authenticate, authenticateAdmin, async (req: any, res) => {
    const { settings } = req.body;
    if (!settings) return res.status(400).json({ error: "Missing settings" });

    try {
      await db.collection('system_config').doc('global').set(settings, { merge: true });
      await logEvent('SYSTEM', `Global settings updated by ${req.user.uid}`, { settings });
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Browser Extension Download
  app.get("/download/extension.zip", (req, res) => {
    const filePath = path.join(process.cwd(), process.env.NODE_ENV === 'production' ? 'dist' : 'public', 'extension.zip');
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Extension not available yet" });
    }
    res.download(filePath, 'esoko-extension.zip');
  });

  // GDPR Compliance Endpoints
  app.post("/api/gdpr/export-data", authenticate, async (req: any, res) => {
    try {
      const userId = req.user.uid;
      
      // Collect all user data
      const userDoc = await db.collection('users').doc(userId).get();
      const userData = userDoc.data();
      
      const transactions = await db.collection('transactions')
        .where('userId', '==', userId)
        .get();
      
      const purchases = await db.collection('purchases')
        .where('buyerId', '==', userId)
        .get();
      
      const products = await db.collection('products')
        .where('traderId', '==', userId)
        .get();
      
      const data = {
        user: userData,
        transactions: transactions.docs.map(doc => ({ id: doc.id, ...doc.data() })),
        purchases: purchases.docs.map(doc => ({ id: doc.id, ...doc.data() })),
        products: products.docs.map(doc => ({ id: doc.id, ...doc.data() })),
        exportDate: new Date().toISOString()
      };
      
      logger.audit('DATA_EXPORT_REQUESTED', userId, { exportType: 'gdpr' }, 'gdpr');
      res.json(data);
    } catch (err: any) {
      logger.error('GDPR data export failed', err);
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/gdpr/delete-data", authenticate, async (req: any, res) => {
    try {
      const userId = req.user.uid;
      const { confirmation } = req.body;
      
      if (confirmation !== 'DELETE_ALL_MY_DATA') {
        return res.status(400).json({ error: "Invalid confirmation text" });
      }
      
      // Anonymize instead of delete for regulatory compliance
      await db.collection('users').doc(userId).update({
        email: `deleted_${userId}@anonymous.local`,
        phone: null,
        firstName: 'Deleted',
        lastName: 'User',
        deletedAt: FieldValue.serverTimestamp(),
        deletionReason: 'gdpr_request'
      });
      
      // Mark transactions as anonymized
      const transactions = await db.collection('transactions')
        .where('userId', '==', userId)
        .get();
      
      for (const doc of transactions.docs) {
        await doc.ref.update({
          userId: 'anonymous',
          anonymizedAt: FieldValue.serverTimestamp()
        });
      }
      
      logger.audit('DATA_DELETION_REQUESTED', userId, { deletionType: 'gdpr_anonymize' }, 'gdpr');
      res.json({ success: true, message: "Data has been anonymized per GDPR requirements" });
    } catch (err: any) {
      logger.error('GDPR data deletion failed', err);
      res.status(500).json({ error: err.message });
    }
  });

  console.log("NODE_ENV:", process.env.NODE_ENV);
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting Vite in middleware mode...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite middleware attached.");
  } else {
    console.log("Starting in production mode (serving dist)...");
    const distPath = path.join(process.cwd(), 'dist');
    if (!fs.existsSync(distPath)) {
      throw new Error("dist/ directory not found. Run `npm run build` first.");
    }
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
