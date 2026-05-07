import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';

export interface UserData {
  uid: string;
  nombre: string;
  apellido?: string;
  email: string;
  carrera?: string;
  ciclo?: string;
  cursos?: string[];
  role?: string;
  createdAt?: unknown;
}

export async function getUserData(uid: string): Promise<UserData | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return { uid, ...snap.data() } as UserData;
}

export async function login(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function register(email: string, password: string, nombre: string, apellido: string, carrera: string) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await setDoc(doc(db, 'users', cred.user.uid), {
    nombre,
    apellido,
    email,
    carrera,
    role: 'student',
    createdAt: serverTimestamp(),
  });
  return cred;
}

export async function loginWithGoogle() {
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

export async function updateUserData(uid: string, data: Partial<Omit<UserData, 'uid' | 'email' | 'role' | 'createdAt'>>) {
  await updateDoc(doc(db, 'users', uid), {
    ...data,
    updatedAt: new Date().toISOString(),
  });
}

export async function signOut() {
  return firebaseSignOut(auth);
}

export { auth };
export type { User };
