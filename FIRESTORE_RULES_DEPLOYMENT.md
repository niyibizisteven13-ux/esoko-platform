# Firestore Rules Deployment Guide

## Issue Fixed
The AdminPortal was getting a `FirebaseError: Missing or insufficient permissions` error because:

1. **Code Issue**: AdminPortal.tsx was querying the users collection using a `where` clause instead of accessing the document by ID
2. **Rules Issue**: Firestore rules needed to explicitly allow authenticated users to access their own user documents

## Changes Made

### 1. AdminPortal.tsx Fixed
- **Before**: Used `getDocs(query(collection(db, 'users'), where('uid', '==', user.uid)))`
- **After**: Uses `getDoc(doc(db, 'users', user.uid))`
- **Benefit**: Direct document ID lookup is more efficient and respects Firestore security rules correctly

### 2. Firestore Rules Updated
Updated the users collection read permission to explicitly allow authenticated users:

```firestore
match /users/{userId} {
  allow read: if isOwner(userId) || isAdmin() || isManager() || (isAuthenticated() && request.auth.uid == userId);
  // ... other rules
}
```

### 3. Added admin_otps Collection Rules
New collection created for admin OTP management:

```firestore
match /admin_otps/{email} {
  allow read: if isAdmin() && request.auth.token.email == email;
  allow create: if isAuthenticated() && isValidAdminOtp(request.resource.data);
  allow update: if isAdmin() && request.auth.token.email == email;
  allow delete: if isAdmin() && request.auth.token.email == email;
}
```

## How to Deploy

### Method 1: Firebase Console (Recommended)

1. Open [Firebase Console](https://console.firebase.google.com/)
2. Select your project (gen-lang-client-0295573451)
3. Navigate to **Firestore Database** → **Rules** tab
4. Copy the entire content of `firestore.rules` from your project
5. Paste it into the Firebase Console Rules editor
6. Click **Publish** button
7. Confirm the deployment

### Method 2: Firebase CLI

If you have Firebase CLI installed:

```bash
# Install Firebase CLI (if not already installed)
npm install -g firebase-tools

# Login to Firebase
firebase login

# Deploy only Firestore rules
firebase deploy --only firestore:rules
```

## Verification

After deploying the rules:

1. **Restart your dev server**: `npm run dev`
2. **Clear browser cache**: Press `Ctrl+Shift+Delete` and clear all cache
3. **Test Admin Portal Access**:
   - Go to login page
   - Click "Admin Portal" link (footer)
   - Enter your admin email: `niyibizisteven13@gmail.com`
   - You should receive an OTP email
   - Enter the OTP to gain access

## Expected Behavior

✅ No more "Missing or insufficient permissions" errors
✅ Admin portal loads successfully
✅ User management features work
✅ OTP emails send correctly

## Troubleshooting

### Still getting permission errors?

1. **Check Rules Playground**:
   - Go to Firebase Console → Firestore → Rules
   - Click "Rules Playground" (right sidebar)
   - Simulate the request:
     - **Auth**: Provide your user UID
     - **Request**: Try different operations (get, list, create)
   - This shows exactly which rule is failing

2. **Verify Authentication**:
   - Open DevTools Console
   - Run: `firebase.auth().currentUser` 
   - Make sure you're logged in

3. **Check User Document**:
   - In Firebase Console → Firestore → Data
   - Navigate to `users` collection
   - Verify your document exists with ID matching your user UID

### Rules didn't update?

- Clear browser cache (Ctrl+Shift+Delete)
- Wait 2-3 minutes for rules to propagate
- Try reloading the page

## Current Firestore Structure

```
firestore/
├── users/
│   └── {uid} (document ID = user's Firebase UID)
│       ├── uid: string
│       ├── email: string
│       ├── role: "admin" | "trader" | "customer" | "manager"
│       ├── name: string
│       └── ... other fields
├── admin_otps/
│   └── {email}
│       ├── otp: string (6 digits)
│       ├── expiresAt: timestamp
│       └── createdAt: timestamp
├── products/
├── transactions/
├── purchases/
└── ... other collections
```

## Security Notes

- ✅ Admin OTP codes are email-validated
- ✅ Only authorized emails can access admin features
- ✅ All user operations are role-based
- ✅ Rules prevent unauthorized data access
- ✅ Document ownership is verified for user data

## Next Steps

1. Deploy the Firestore rules (see Method 1 or 2 above)
2. Restart your dev server: `npm run dev`
3. Test the admin portal at `/admin-portal`
4. Verify all functionality works without permission errors
