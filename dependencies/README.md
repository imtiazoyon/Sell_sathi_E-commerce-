# Native dependencies

The checked-in source intentionally excludes binary archives and signing material.
build-qa.sh downloads pinned WebRTC Android 150.7871.10, Java-WebSocket 1.6.0 and SLF4J API 2.0.13 from Maven Central and verifies SHA-256 before use.
The corresponding upstream license files are included. Android SDK 35, build tools and ECJ must be supplied separately per the build script.
