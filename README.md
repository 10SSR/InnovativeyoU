# InnovativeyoU

**Idea to working prototype: find it, check it, buy it, build it.**

InnovativeyoU is a full-stack electronics, robotics, drones, IoT, and embedded systems platform built with **Next.js (App Router)**, **TypeScript**, **Firebase** (Auth, Cloud Firestore, Firebase Storage), **Google Gemini**, **Razorpay**, and **Resend**.

---

## Step-by-Step Setup Guide (Firebase)

### 1. Prerequisites
- **Node.js 20+** and **npm**
- A **Firebase** project ([console.firebase.google.com](https://console.firebase.google.com))
- A **Google AI Studio** API key for Gemini ([aistudio.google.com](https://aistudio.google.com))
- A **Razorpay** account in Test Mode ([dashboard.razorpay.com](https://dashboard.razorpay.com))
- A **Resend** account ([resend.com](https://resend.com))

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Firebase
1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com).
2. **Authentication:** Enable **Email/Password** and **Google** sign-in providers.
3. **Cloud Firestore:** Create a Firestore database in production mode.
4. **Firebase Storage:** Enable Storage.
5. **Security Rules:** Deploy `firestore.rules` and `storage.rules` (using `firebase deploy --only firestore:rules,storage` or paste them into the Firebase Console Rules tabs).
6. **Web App Config:** Go to **Project Settings &rarr; General &rarr; Your apps &rarr; Web app** and copy the `NEXT_PUBLIC_FIREBASE_*` values.
7. **Service Account:** Go to **Project Settings &rarr; Service accounts &rarr; Generate new private key** to get `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`.

### 4. Fill in `.env.local`
`.env.local` is already created and gitignored. Fill in all values from [`.env.example`](.env.example):

| Variable | Public / Secret | Where to find it |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Public | `http://localhost:3000` locally |
| `NEXT_PUBLIC_APP_NAME` | Public | `InnovativeyoU` |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Public | Firebase Project Settings &rarr; Web App |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Public | Firebase Project Settings &rarr; Web App |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Public | Firebase Project Settings &rarr; Web App |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Public | Firebase Project Settings &rarr; Web App |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Public | Firebase Project Settings &rarr; Web App |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Public | Firebase Project Settings &rarr; Web App |
| `FIREBASE_PROJECT_ID` | Server | Service Account JSON (`project_id`) |
| `FIREBASE_CLIENT_EMAIL` | **SECRET** | Service Account JSON (`client_email`) |
| `FIREBASE_PRIVATE_KEY` | **SECRET** | Service Account JSON (`private_key`, keep `\n` escaped in quotes) |
| `GEMINI_API_KEY` | **SECRET** | Google AI Studio |
| `GEMINI_MODEL` | Config | e.g. `gemini-2.5-flash` |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Public | Razorpay Dashboard &rarr; API Keys |
| `RAZORPAY_KEY_SECRET` | **SECRET** | Razorpay Dashboard &rarr; API Keys |
| `RAZORPAY_WEBHOOK_SECRET` | **SECRET** | Razorpay Dashboard &rarr; Webhooks |
| `RESEND_API_KEY` | **SECRET** | Resend Dashboard &rarr; API Keys |
| `EMAIL_FROM` | Config | e.g. `InnovativeyoU <orders@yourdomain.com>` |
| `ADMIN_EMAILS` | Config | Comma-separated admin emails |

### 5. Seed Firestore & Run Locally
```bash
npm run seed:firebase
npm run dev
```
Open **http://localhost:3000**. Sign up with an email in `ADMIN_EMAILS` to automatically receive admin access.

### 6. Verification Commands
```bash
npm test            # Vitest unit tests
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint
npm run build       # Production Next.js build
```
