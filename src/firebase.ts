import { initializeApp } from 'firebase/app';
import { getAuth, setPersistence, browserLocalPersistence, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore, doc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';
import { logger } from './lib/logger';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId = firebaseConfig.firestoreDatabaseId?.trim() || undefined;
logger.info("Firebase initialized with project:", firebaseConfig.projectId);
logger.info("Using Firestore database ID:", firestoreDatabaseId || "(default)");

// Use initializeFirestore with settings to handle potential connectivity issues in iframe/proxy environments
export const db = initializeFirestore(app, {
  experimentalForceLongPolling: true,
  useFetchStreams: true,
}, firestoreDatabaseId);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Set persistence to local to ensure sessions are maintained correctly in iframes
setPersistence(auth, browserLocalPersistence).catch(err => {
  console.error("Firebase Auth: Failed to set persistence:", err);
});

export const storage = getStorage(app);
export { serverTimestamp, Timestamp };

// Firestore is initialized above. We exclude an explicit read-based connection test here because
// app security rules may intentionally block root document reads and that would create misleading
// permission warnings in the console.

export default app;
