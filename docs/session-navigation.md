# Browser session and call summary

The user's authenticated session envelope (access/refresh token and expiry only) is retained on the same origin in persistent browser storage, following the underlying provider's expiry/revocation rules. The password is never retained here. Recovery links remain tab-local. Logout removes the persistent session and sets a migration marker so an old tab cannot restore a legacy credential. Cross-tab refresh uses Web Locks where supported, and checks that the credential has not been replaced before writing the provider's rotated token. Transient snapshot errors show a Retry state instead of logging out. If the provider rejects a refresh, authentication is required again.

Market routes retain the current page in browser history. A product dialog creates a nested history entry so Back can close it. Normal navigation does not terminate a session.

The call record is attributed to the initiating buyer or admin, and shown on the corresponding outgoing/incoming side. AI fallback records without an explicit caller direction are buyer-initiated. No recording/transcript or raw call content is added.
