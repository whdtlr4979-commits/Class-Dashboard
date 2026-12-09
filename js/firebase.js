// Firebase 앱·DB·인증 초기화. 로컬 테스트(?emulator=1)에서는 에뮬레이터에 연결한다.
import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth, connectAuthEmulator, signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
import { firebaseConfig } from './config.js';

export const isEmulator = ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).get('emulator') === '1';

export const isConfigured = isEmulator || firebaseConfig.projectId !== 'REPLACE_ME';

export const app = initializeApp(isEmulator
  ? { projectId: 'demo-class-dashboard', apiKey: 'demo-key', authDomain: 'localhost' }
  : firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

if (isEmulator) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  window.__testSignIn = (email) => signInWithCredential(
    auth,
    GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })),
  );
}
