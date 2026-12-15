# Username account recovery

Keep usernames without email. Account settings → Recovery code verifies the
current password, creates a 256-bit random code, replaces the previous code and
shows it once as selectable text. Save it outside Bevi. The server keeps only
its hash, with 365-day expiry. No raw code or password enters drafts or diagnostics.
Generation is available to existing accounts; signup reminds people to save a code.
Accounts without a previously saved code still need founder assistance.

Forgot password on sign-in accepts username, saved code and a confirmed new
password. A valid code reserves exactly one request ID/password intent. An
uncertain response can retry the identical request for 5 minutes; a completed
retry returns a receipt without another mutation. A different request/password
cannot reuse an active reservation. Every failed password update attempts to
release the reservation, including transient Auth failures. If a worker crashes
or abort cannot reach the database, an unfinished reservation becomes available
for a fresh request after 5 minutes. A completed reset never reopens its code.
Inputs remain in screen memory for retries and clear on success/unmount; there
is no credential persistence. Cancellation before submission changes nothing;
after an uncertain response, try signing in with the new password or retry the
same request promptly. If the reservation expires without confirmation and the
new password does not work, submit the saved code again with a fresh request.

The Edge handler verifies generation JWT+password itself because reset is
signed-out. Service-only RPCs hash/consume proof, persist failed-attempt throttles
and reject replay. Generation charges a per-user allowance of 5 attempts per
hour before checking the password; successful rotation is also limited to 3 per
hour. Signed-out reset charges 50 attempts per hour against a keyed hash of the
gateway-provided client IP, with no per-handle or global bucket. Admission fails
closed when its counter cannot be written. Supabase Auth Admin updates the existing user's password; it
does not change username, identity, rankings, follows or saved lists. Auth revokes
refresh sessions on password update; already-issued access JWTs can remain usable
until their configured expiry. Sign in again and generate a new recovery code.

Backend deployment must include account-recovery and its migrations, with the
standard injected Supabase URL/anon/service-role credentials and the dedicated
server-only `ACCOUNT_RECOVERY_HMAC_SECRET`. Missing HMAC configuration returns
503; never substitute the service-role key. Verify gateway IP-header provenance
before rollout, as described in DEVELOPMENT-ARJUN.md §16. No SMTP or new client
secret is required. Release verification: generate/save a code on native
and web, sign out, recover, sign in and check the same identity/content. Check
old refresh-session rejection, replay/expiry/throttle, a lost response retry,
current-password failure and account deletion. Automated mocked/pgTAP tests do
not establish deployed Auth or device session behavior.

Auth behavior references: [Admin password update](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid),
[session lifetime](https://supabase.com/docs/guides/auth/sessions).
