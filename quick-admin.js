import admin from 'firebase-admin';
import { readFileSync } from 'fs';

console.log('Adding admin user...');

const serviceAccount = JSON.parse(readFileSync('./service-account.json', 'utf8'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://ai-studio-53b330d5-d591-4234-8a56-0fbc7548b640.firebaseio.com'
});

const db = admin.firestore();
const auth = admin.auth();

async function addAdmin() {
  try {
    const user = await auth.getUserByEmail('niyibizisteven13@gmail.com');
    console.log('User found:', user.uid);

    await db.collection('admin_users').doc(user.uid).set({
      email: user.email,
      uid: user.uid,
      role: 'admin',
      createdAt: new Date(),
      permissions: ['read', 'write', 'delete']
    });

    console.log('✅ Admin user added!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

addAdmin();