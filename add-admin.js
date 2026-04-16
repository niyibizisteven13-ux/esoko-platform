import admin from 'firebase-admin';
import { readFileSync } from 'fs';

console.log('Starting admin user creation script...');

try {
  const serviceAccount = JSON.parse(readFileSync('./service-account.json', 'utf8'));
  console.log('Service account loaded successfully');

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: 'https://ai-studio-53b330d5-d591-4234-8a56-0fbc7548b640.firebaseio.com'
  });

  console.log('Firebase Admin initialized');

  const db = admin.firestore();
  const auth = admin.auth();

  async function addAdminUser() {
    try {
      console.log('Getting user by email...');
      // Get user by email
      const userRecord = await auth.getUserByEmail('niyibizisteven13@gmail.com');
      console.log('Found user:', userRecord.uid);

      console.log('Adding to admin_users collection...');
      // Add to admin_users collection
      await db.collection('admin_users').doc(userRecord.uid).set({
        email: userRecord.email,
        uid: userRecord.uid,
        role: 'admin',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        permissions: ['read', 'write', 'delete']
      });

      console.log('✅ Admin user added successfully!');
      console.log(`User ID: ${userRecord.uid}`);
      console.log(`Email: ${userRecord.email}`);
      process.exit(0);
    } catch (error) {
      console.error('❌ Error adding admin user:', error);
      console.error('Error details:', error.message);
      process.exit(1);
    }
  }

  addAdminUser().catch((error) => {
    console.error('❌ Unhandled error:', error);
    process.exit(1);
  });
} catch (error) {
  console.error('❌ Script initialization error:', error);
  console.error('Error details:', error.message);
  process.exit(1);
}