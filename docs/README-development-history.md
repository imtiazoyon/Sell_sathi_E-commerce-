# Current hotfix: v0.1.21 QA audio
See AUDIO-HOTFIX-QA.md for current package and verification, and previous v0.1.20 scope below (historical).

# SalesSathi Market — Native Android QA v0.1.20 (Part 20)
Genuine native Android Java / XML and native WebRTC media, not a WebView or Play Store release. Package `com.salessathi.market.qa`, version code 21, Android 8/API26+, target SDK35, arm64-v8a/armeabi-v7a/x86_64/x86. Test signature matches earlier Market QA v0.1.0–v0.1.19; actual device upgrade is still to be tested. Separate from SalesSathi Controller.

**Status:** integrated build and synthetic/isolated QA completed. No physical Android/emulator, eligible verified live test accounts, native two-device audio or provider tests were available. The app is a personal-test build, not full production/web parity or a bug-free claim. See FINAL-QA-REPORT.md for current feature map, gaps and test checklist. PARTS.md preserves all 20 sequential checkpoints.

Buyer: storefront/catalog, verified account, exact variants, session cart, preview checkout incl sample COD/coupon and online simulation, own saved addresses/orders/PDF, wishlist/verified demo review, text Inbox, AI order proposal review. Seller: verified role dashboard/analytics/product/catalog variants/photos/edit, sample orders/fulfillment, coupons, audit and rules-only quick actions, Seller Inbox. Native human calling via existing verified SQL signaling, WebRTC and device route/proximity pilot; foreground only, STUN only, no real delivery/payment.
Three features require separately approved backend/client changes: immediate native text AI (uses existing scheduled fallback instead), guarded native website settings write (local draft/web fallback), and native Gemini Live audio (disabled). The source includes candidate patches/SQL and local fixtures, not live changes.

## Build
Use Android SDK 35/build tools, JDK and Eclipse ECJ as documented in build-qa.sh. The build fetches/checks exact Maven WebRTC/Java-WebSocket/SLF4J public pinned dependencies if absent; see dependencies/README.md. Source archive includes licenses/checksums and no signer private key or build outputs. Use authorized same QA keystore to update earlier test installs; signer must be supplied separately via environment, not embedded. Do not use this QA key in production. 
