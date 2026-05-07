import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyBfq0ym__m7m7w-1qLVsyFzYNeraoaAdEg",
  authDomain: "chat-upc.firebaseapp.com",
  projectId: "chat-upc",
  storageBucket: "chat-upc.firebasestorage.app",
  messagingSenderId: "573165585051",
  appId: "1:573165585051:web:08d16511b96815113afc3e",
  measurementId: "G-1ZFN22HJES"
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
