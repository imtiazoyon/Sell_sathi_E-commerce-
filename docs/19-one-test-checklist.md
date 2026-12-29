# একবারে MarketPro Test — লোকাল পরীক্ষার চেকলিস্ট
**এটি নতুন multi-vendor development candidate। পুরোনো SalesSathi live site/app বদলায়নি। কোনো আসল ক্রয়, টাকা, কুরিয়ার বা customer data ব্যবহার কোরো না।** Source/setup PC-তে চালাতে হবে; ZIP ফোনে install করা যায় না। Native Android-এর আসল Gradle build Android SDK Platform 37.0-এর license acceptance-এ আটকে গেছে; APK তৈরি হয়নি। এখন web test করা যাবে। APK-র জন্য Android Studio SDK Manager-এ official license review/accept এবং exact SDK install করে build চালাতে হবে।

## ১. শুরু
18-phase12-preview-runbook.md অনুসরণ করে PC-তে localhost preview চালাও। Windows হলে WSL2/Linux setup প্রয়োজন।
- Customer: http://127.0.0.1:8081
- Seller: http://127.0.0.1:3001
- Admin: http://127.0.0.1:3002
চালু করলে temporary credentials.txt এর path দেখাবে। সেখানকার test password ব্যবহার করো; real Gmail, bank information বা password নয়। Payment simulation optional demo-payment mode; default OFF। Native debug হলে USB/ADB reverse, Metro ও local backend চালু রাখতে হবে; build না থাকলে web দিয়ে test।

## ২. Customer
- Guest: দুই seller-এর Synthetic preview product দেখো। Search/category, gallery, stock/variant, loading/error/retry।
- buyer1@example.invalid দিয়ে sign in। দুই seller-এর পণ্য cart, wishlist, address, qty। Stock-এর বেশি নিলে আটকাবে।
- Quote এবং QA10 coupon, মোট দাম/seller split/tax/delivery; explicit confirm ছাড়া order নয়। শুধু simulated COD।
- Parent/suborder status; buyer2 দিয়ে buyer1-এর private order/cart যেন দেখা না যায়।
- Support/dispute: seller/admin reply নিজের thread-এ; review শুধু delivered paid synthetic purchase এবং moderation।

## ৩. Seller
- seller1@example.invalid দিয়ে own product/stock/order; seller2 account-এ seller1-এর private operations না চলে।
- Synthetic draft, variant/stock, submit/moderation; admin approve হলে public catalog। Pending/rejected/suspended store public নয়।
- Buyer order confirm/pack/ship/deliver flow; আসল courier নয়।
- Finance ledger-derived; commission, pending earnings/hold/withdrawal demo। বাস্তব টাকা/ব্যাংক নয়।

## ৪. Admin
- operator@example.invalid দিয়ে sellers approval, catalog moderation, overview, support/dispute, coupon/banner/settings।
- Restricted identity permission নেই, self-grant নেই।
- Explicit demo-payment mode-এ local simulation/refund; withdrawal কেবল local demo। Real funds নয়।
- Verified review approval, support/dispute resolution (automatic refund নেই)।

## ৫. শেষ
- 360/390/430 phone-width ও desktop; refresh, login persistence, logout, back/keyboard, slow/error/retry। Actual Android হলে safe area/text input/USB disconnect পরীক্ষা।
- Ctrl+C দিয়ে preview ও Metro বন্ধ, adb reverse remove। Temporary demo DB মুছে যাবে; আগের SalesSathi বদলাবে না।
- সমস্যা হলে exact screen, action, error/screenshot নোট করো; password/token/real contact তথ্য নয়।
- Native install, real gateway/courier/KYC/iOS production-ready নয়।
