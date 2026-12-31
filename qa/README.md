# Private shared-data manual QA preview
- Candidate only, new separate Cloudflare Worker name. Never deploy over old Worker.
- Build: `node qa/build-qa.mjs controller|market`; deploy `npx wrangler deploy --config wrangler.jsonc`.
- Source migration checkout remains untouched; generated QA assets not committed.
- Static files are protected by Basic auth (set new Worker secret QA_ACCESS_PASSWORD, minimum 24 chars; not any production secret).
- No cron, Worker AI, Gemini, provider secrets, native AI or outbound external calls in QA Worker. All /api/* returns 503; generated assets include a marker that suppresses browser Gemini text and voice requests and removes model-call UI in this QA. Ordinary test messages may be processed by the unchanged shared live scheduler.
- Direct client Supabase public API and authenticated RPCs remain original shared DB. User test writes may appear on production. Use only designated demo accounts/products, no real customer details. Existing live scheduler may respond to shared demo messages. Do not register new accounts/send recovery emails from candidate.
- Physical device functionality and provider tests remain distinct.
