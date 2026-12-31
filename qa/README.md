# Private shared-data web preview
- Candidate Worker only; never deploy over the existing live Worker.
- Build: `node qa/build-qa.mjs market`; deploy with the private QA configuration.
- Static assets and isolated `/api/qa/gemini-chat` require the existing Basic access secret. The route verifies the Market account and first-use adult/public-information consent.
- Set `GEMINI_API_KEY` separately in the private Market Worker secret configuration to enable the isolated Gemini 3.5 Flash-Lite conversation. Do not put the key in files, frontend or GitHub. No automatic billing.
- The isolated assistant uses fictional sample product examples, receives only the message supplied by the person, and stores nothing in the shared database. No actual order, catalog, history, private account data or tools enter the provider request. No legacy AI endpoint, cron, native AI or voice-provider activation.
- Ordinary Support messages and user-authorized store actions remain connected to the shared database; only use designated accounts/fictional data. Changes may appear in the other website; existing live scheduler remains independent.
- Physical device/provider tests remain distinct.
