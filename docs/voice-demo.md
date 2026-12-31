# Verified-account AI Call Demo (Market Inbox)

Verified buyers and administrators see the AI Call Demo entry point in the E-commerce Inbox. Guests must sign in; the server rejects unverified accounts. It uses the main SalesSathi
`/api/agent/voice-demo` Worker route. It is inactive until the owner
configures a free-project Gemini key and sets VOICE_DEMO_ENABLED to verified. The private shared-data QA candidate explicitly suppresses the Gemini Live demo and fallback before microphone capture: no provider activation is implied. The Google project's Free tier must remain unbilled.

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

## Speaker and call record
The Inbox call icon is a phone glyph. In the active phone call, Speaker uses the
browser's audio output API only when supported. An unambiguous, explicitly
named speaker can be selected and toggled back to the original/default output.
Other available routes can be selected in the output panel. When the browser
does not expose separate hardware outputs, the panel explicitly advises using
the phone's system output/volume controls; it does not pretend to switch the
physical speaker. Device labels/IDs never leave the browser.

The additive `backend/voice_call_records.sql` migration stores only server-issued
call IDs, linked buyer conversation, server-reported start/end times and an
outcome. A caller reports when the provider becomes ready and when the call
ends, so this is operational metadata, not proof of billing or a recording.
Buyer and authorized administrator can see the completed call card in that
buyer's Inbox; an administrator's own demonstration call is not assigned to
a customer. Missing end reports display unknown duration after expiry. Calls
are separate from text-message rows and do not create new AI jobs or human
priority events. No audio or transcript is stored. New call records need the
matching Controller release and database migration.
