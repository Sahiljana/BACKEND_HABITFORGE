import admin from 'firebase-admin';
import dotenv from 'dotenv';
dotenv.config();

function getFirebaseCredential() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    try {
      const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
      return admin.credential.cert(serviceAccount);
    } catch (err) {
      console.error('Invalid FIREBASE_SERVICE_ACCOUNT_KEY JSON:', err.message);
    }
  }

  return admin.credential.applicationDefault();
}

if (!admin.apps.length) {
  admin.initializeApp({
    credential: getFirebaseCredential(),
    projectId: process.env.FIREBASE_PROJECT_ID,
  });
}

export default admin;
