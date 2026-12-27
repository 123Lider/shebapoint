# Validation matrix

This matrix records observed evidence, not claims of live cloud validation.  The repository cannot access the owner’s Firebase, Vercel, Telegram, or administrator credentials in this environment.

| Requirement / public output | Check | Observed result | Status |
|---|---|---|---|
| Root user website | Local HTTP request to `/` | `200`; root document forwards to `/firebase/customer/` | Verified locally |
| User direct page and refresh URLs | Local HTTP requests to `/firebase/customer/`, login, and a service form | All returned `200` | Verified locally |
| Admin direct page and refresh URLs | Local HTTP requests to `/admin/sakib`, dashboard, and settings using configured rewrite rules | All returned `200` | Verified locally |
| Reported legacy URLs | Local HTTP request to `/sheba-point/firebase/customer/` | `307` to supported path | Verified locally |
| Legacy `pages/login.html` | Local HTTP request | `200`, rewritten to actual customer login | Verified locally |
| Broken relative files/assets | Scan of every Firebase HTML `href` and `src` relative reference | No missing relative target found | Verified locally |
| Vercel route destinations | Parse `vercel.json`; verify every HTML destination exists | Passed as `DEPLOYMENT_CONTRACT_OK` | Verified locally |
| Customer authentication UX | Inspect login markup and client contract | Phone form and reCAPTCHA/OTP flow present; no registration UI | Static verification only |
| Live OTP and first-user creation | Firebase Auth and Firestore interaction | Cannot run without authorized domain, live OTP/test number, and Firebase access | Blocked externally |
| Customer data and uploads | Firestore/Storage client calls and rules syntax | Code/rules inspected and JavaScript syntax passed | Static verification only |
| Admin authorization | Firebase custom-claim checks in client/rules/functions | Code contract present | Static verification only, requires real claimed admin |
| Admin request update | Client batch writes request status and audit event | JavaScript syntax passed; runtime needs Firestore/admin claim | Blocked externally |
| Telegram token secrecy | Scan shared browser Firebase code and Function architecture | No token-format value in frontend; callable functions require admin claim; private config has no client rule | Verified statically |
| Telegram configuration and test | Admin settings page, callable exports | UI and `configureTelegram`/`testTelegram` exports present | Static verification only, requires function secret and bot |
| Persistent notifications | Firestore trigger exports for requests, updates, users, audit events | Trigger exports found in Functions source and use server-side fetch | Static verification only, deployment required |
| Duplicate delivery suppression | Function `telegramDeliveries/{eventId}` create gate | Present in deployed-source contract | Static verification only |
| Notification preferences | Settings checkboxes and Function category gate | UI passes selections and Function suppresses disabled categories | JavaScript syntax and source contract verified |
| Firestore/Storage rules | Rules files configured by `firebase.json` | Rules file paths and configuration parse correctly | Static verification only, emulator/live deployment required |
| Vercel packaging | `npx vercel build --prod` | Attempted, but CLI stalled without output or project authentication and was cancelled | Blocked externally |
| Browser UI, console, and network errors | Browser automation | Browser bridge was unavailable in this environment | Blocked externally |
| Product/cart/checkout/payment/inventory workflows | Repository feature inventory and Function trigger exports | The supplied frontend has no product/cart/checkout screens or data model. Backend Telegram triggers now cover future `orders`, `payments`, `products`, and `inventory` writes, but cannot be live-tested until those collections are used and Functions are deployed. | Static verification only |

## Commands that must be run by a project owner for final acceptance

```bash
cd /c/Users/Md\ Tahsen/Downloads/sheba-point-platform
cd firebase/functions && npm install && cd ../..
npx firebase-tools login
npx firebase-tools functions:secrets:set TELEGRAM_CONFIG_KEY --project shebapoint-23f5b
npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage,functions --project shebapoint-23f5b --config firebase/firebase.json
npx vercel login
npx vercel --prod
```

Then perform: customer OTP sign-in, one application upload, admin claim sign-in, request status update, Telegram configuration/test, and creation/update trigger tests with every website browser closed.
