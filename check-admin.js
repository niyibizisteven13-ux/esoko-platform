import admin from 'firebase-admin';
import { readFileSync } from 'fs';

console.log('Checking admin users...');

try {
  const serviceAccount = JSON.parse(readFileSync('./service-account.json', 'utf8'));

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: 'https://ai-studio-53b330d5-d591-4234-8a56-0fbc7548b640.firebaseio.com'
  });

  const db = admin.firestore();

  async function checkAdmins() {
    try {
      console.log('Getting admin users...');
      const snapshot = await db.collection('admin_users').get();

      if (snapshot.empty) {
        console.log('No admin users found. Creating one...');

        // Get user by email
        const auth = admin.auth();
        const userRecord = await auth.getUserByEmail('niyibizisteven13@gmail.com');
        console.log('Found user:', userRecord.uid);

        // Add to admin_users collection
        await db.collection('admin_users').doc(userRecord.uid).set({
          email: userRecord.email,
          uid: userRecord.uid,
          role: 'admin',
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          permissions: ['read', 'write', 'delete']
        });

        console.log('✅ Admin user created successfully!');
      } else {
        console.log('Existing admin users:');
        snapshot.forEach((doc) => {
          console.log(`- ${doc.id}: ${doc.data().email}`);
        });
      }

      process.exit(0);
    } catch (error) {
      console.error('❌ Error:', error.message);
      process.exit(1);
    }
  }

  checkAdmins().catch((error) => {
    console.error('❌ Unhandled error:', error);
    process.exit(1);
  });
} catch (error) {
  console.error('❌ Script initialization error:', error.message);
  process.exit(1);
}