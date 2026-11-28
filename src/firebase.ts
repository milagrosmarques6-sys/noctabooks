import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyA4ISaxWOuOjyKf0RNSx1hjyLBPywz4VGo",
  authDomain: "noctaboos.firebaseapp.com",
  projectId: "noctaboos",
  storageBucket: "noctaboos.firebasestorage.app",
  messagingSenderId: "1097584195863",
  appId: "1:1097584195863:web:69eba9d24c00f3b1c7df52",
  measurementId: "G-XM5JCV84RM"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
