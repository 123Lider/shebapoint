# Sheba Point — Customer Portal + Admin Dashboard

দুটি আলাদা multi-page website:
- `customer/` — গ্রাহক পোর্টাল
- `admin/` — অ্যাডমিন ড্যাশবোর্ড

## Local preview
Python 3 installed থাকলে project root থেকে:
```bash
python -m http.server 8080
```
তারপর খুলুন:
- Customer: http://localhost:8080/customer/
- Admin: http://localhost:8080/admin/

Windows: `run.bat` ডাবল-ক্লিক করলেও হবে।

## Demo login
- Customer: যেকোনো ১০+ ডিজিটের মোবাইল নম্বর (OTP নেই; account creation নেই)
- Admin phone: `01347062830`
- Admin PIN: `1234`

## বর্তমান ডেমো সীমাবদ্ধতা
- Firebase এখনো সংযুক্ত নয়।
- ডেটা একই browser + একই localhost origin-এর `localStorage`-এ থাকে। Admin ও Customer একই origin থেকে চালাতে হবে।
- ফাইল ইনপুটে শুধু ফাইলের নাম রেকর্ড হয়; ফাইল সার্ভারে আপলোড হয় না।
- Browser data clear করলে আবেদন মুছে যাবে।
- এটি UI/flow preview; production-ready authentication, database, file storage বা security নয়।

## Firebase পরে যুক্ত করার পরিকল্পনা
`shared/firebase-config.js`-এ Firebase modular SDK config বসিয়ে:
- Phone Authentication + OTP verification
- Firestore: `users`, `serviceRequests`, `serviceCatalog`, `auditLogs`
- Cloud Storage: private evidence uploads
- Firestore Security Rules: user নিজের আবেদন ছাড়া অন্য কিছু পড়তে পারবে না; admin role server-verified custom claims দিয়ে নিয়ন্ত্রিত হবে।
- Admin role কখনো client-side hard-coded phone/PIN দিয়ে production-এ দেবেন না।

## Privacy & lawful-use safeguards
NID ও জন্ম নিবন্ধনের তথ্য অত্যন্ত সংবেদনশীল। ডেমোতে আসল তথ্য দেবেন না। বাস্তবে চালুর আগে privacy notice, consent, access control, encryption, retention/deletion policy ও অনুমোদিত কর্মী-অ্যাক্সেস ব্যবস্থা করতে হবে।
এই সাইট সরকারি ওয়েবসাইট নয় এবং সরকারি ডাটাবেসে প্রবেশ করে না। এটি কোনো ব্যক্তির নাম/ঠিকানা দিয়ে NID নম্বর বের করে না, NID PDF/সার্ভার কপি তৈরি করে না, এবং OTP/password সংগ্রহ করে না। কেবল আবেদনকারীর নিজস্ব নথি ও বৈধ অনুমোদনভিত্তিক সহায়তার অনুরোধ নেওয়ার UI আছে।
