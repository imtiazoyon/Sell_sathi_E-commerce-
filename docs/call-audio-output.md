# Call controls and audio output

Customer and Controller browser calls share the same presentation and route logic: large accessible Mute, Earpiece, Loudspeaker, End call controls, explicit current output, and optional browser audio device chooser. The Market AI call uses the same route controller against its actual playback AudioContext. Human calls route their actual remote HTML audio element, not the ringtone context.

A physical route is shown as selected only when the browser exposes an unambiguous matching device and reports the requested sink after setSinkId. System default is not assumed to be the earpiece. When no separate output is exposed, the interface offers available alternatives and explains that the phone/browser controls audio. Some mobile browsers expose neither output, and cannot force earpiece/loudspeaker switching from the web. Native Android audio-routing functionality and physical device testing are separate. No call recording or database changes.

QA: synthetic device IDs and successful/rejected/unavailable setSinkId cases; real local Chromium-to-Chromium WebRTC packet/playback and two call directions; mock Gemini AI playback/call regression; check real Android Chrome and external audio routes before claiming physical speaker switching.

If a selected headset disappears or enumeration fails, the route stays marked unavailable/unverified, never system default. The recovery panel opens and explicit default selection is available even when enumeration fails. This avoids silently redirecting private headset audio to the loudspeaker. Test disconnect and failed recovery in physical QA.
