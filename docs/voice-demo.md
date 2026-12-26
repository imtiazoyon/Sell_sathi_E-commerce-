# Verified-account AI Call Demo (Market Inbox)

Verified buyers and administrators see the AI Call Demo entry point in the E-commerce Inbox. Guests must sign in; the server rejects unverified accounts. It uses the main SalesSathi
`/api/agent/voice-demo` Worker route. It is inactive until the owner
configures a free-project Gemini key and sets VOICE_DEMO_ENABLED to verified. The Google project's Free tier must remain unbilled.

The modal requires explicit consent before obtaining microphone permission;
it sends only spoken demo audio directly to Gemini, using a short-lived
single-use constrained token. No recorded audio file or transcript is saved
by SalesSathi. No customer message, order, name, private database record,
payment credential, or automatic order action is forwarded. Don't say
personal data in the demo. Free-tier data may be used by Google to improve
its services. Audio-only; no camera access. The worklet converts the actual
device audio rate to 16kHz signed PCM in 40ms chunks; output PCM is 24kHz.
Interruptions clear queued playback. A clear goodbye can invoke end_demo_call, which stops capture immediately and plays the final farewell before closing the current call (maximum 6.5 seconds). No other function is accepted. The phone-style screen shows elapsed time, remaining demo time, a mute control and a red End Call control. Mute, call timeout, quota errors,
closing the dialog, hiding the tab, leaving the Inbox and signing out
terminate or mute media as appropriate.

The sample notebook and pen are fictional. This is not a live catalog voice
integration or actual customer phone service. No real model call has been
validated until the owner supplies a valid free-tier Gemini key and performs a
sample call. Browser verification uses a fake mic and mock provider socket.
Run `node tests/voice-demo-protocol.mjs` and `node tests/chat-browser.mjs`.
