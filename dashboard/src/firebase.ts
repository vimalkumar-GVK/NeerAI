import { initializeApp, getApps, getApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";

const firebaseConfig = {
    apiKey: "AIzaSyCvhdV1BdpvGvYaVQtsklOp2gbpyeh8-Y8",
    authDomain: "neer-ai-8c078.firebaseapp.com",
    projectId: "neer-ai-8c078",
    storageBucket: "neer-ai-8c078.firebasestorage.app",
    messagingSenderId: "560481926414",
    appId: "1:560481926414:web:437eb7fb8def90a70dab5f",
    measurementId: "G-P6PNEJTYEF"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

let analytics: any = null;
isSupported().then((supported) => {
    if (supported) {
        analytics = getAnalytics(app);
    }
});

export { app, analytics };
