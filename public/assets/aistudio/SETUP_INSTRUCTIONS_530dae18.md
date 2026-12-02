# Firebase Setup for NepeX Authentication

To enable real authentication + Google sign-in + cloud chat storage, you need to:

## 1. Create a Firebase Project
1. Go to https://console.firebase.google.com
2. Click **"Add project"** and follow the setup wizard
3. Once created, you'll land in the Firebase Console

## 2. Register Web App
1. In the left nav, go to **Project settings** (gear icon)
2. Under **"Your apps"**, click the **Web icon** (</>) to create a new web app
3. Name it `mini-ai-project` (or whatever you like)
4. **Copy the entire config object** — you'll paste it into `firebase.js`

## 3. Enable Authentication Methods
1. In the left nav, go to **Build → Authentication**
2. Click **Get Started** (if prompted)
3. Go to the **Sign-in method** tab
4. Enable these providers:
   - **Email/Password** ✅
   - **Google** ✅
5. For Google, you may optionally configure a support email and a developer contact email

## 4. Enable Firestore Database
1. In the left nav, go to **Build → Firestore Database**
2. Click **Create database**
3. Choose **Start in test mode** (easiest for getting started)
4. Select a location closest to you

## 5. Configure Authorized Domains
1. Go to **Build → Authentication → Settings**
2. Under **Authorized domains**, add:
   - `localhost`
   - (your actual domain later, e.g. `nepex.example.com`)
3. This is required for OAuth redirects

## 6. Paste Config into `firebase.js`
1. Open `C:\Users\prash\OneDrive\Desktop\mini-ai-project\firebase.js`
2. Replace the placeholder config with your real one:

```js
const firebaseConfig = {
  apiKey: "YOUR_API_KEY_HERE",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID_MEASUREMENT_ID"
};
```

## 6. Run Your Site
- Open `index.html` in a browser, or use `Live Server` in VS Code
- The auth screen should appear on load
- Sign up with email/password, or click "Sign in with Google"

## 7. (Optional) Restrict Access Later
When you're ready, change Firestore security rules from test mode to locked-down rules that only allow the authenticated user to read/write their own `users/{uid}/chats` docs.

---

## Files Created / Modified
- `firebase.js` — Firebase init + make `window.firebaseAuth` / `window.firebaseDb` available
- `auth.js` — Auth screen UI, signup/signin/Google handlers, Firestore sync, profile UI updates
- `auth.css` — Styling for the auth screen (signup, signin, Google button)
- `index.html` — Added Firebase SDKs, auth CSS link, auth screen HTML, `<script src="auth.js">`
- `script.js` — Wired `saveChats()` → local + Firestore; added `initAuthListener()` call on load

## Quick Test (without real Firebase)
If you don't paste real config keys, the app gracefully falls into a **local-only demo mode** where:
- You can create chats that stay in `localStorage` only
- No auth screen appears (just open the app)
- Chats are lost when the browser tab closes

This keeps the UI usable even before you've set up Firebase.
