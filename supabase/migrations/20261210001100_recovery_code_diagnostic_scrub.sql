begin;

-- Include the saved-code display and normalized forms in the server scrubber.
create or replace function private.scrub_app_error_text(p_text text) returns text
language sql immutable set search_path = public, extensions as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    coalesce(p_text,''), '(https?://[^[:space:]"<>?#]+)[?#][^[:space:]"<>]*', '\1', 'gi'),
    'Bearer[[:space:]]+[a-zA-Z0-9._~+/=-]+', 'Bearer [redacted]', 'gi'),
    'eyJ[a-zA-Z0-9_-]{5,}\.[a-zA-Z0-9_-]{5,}(\.[a-zA-Z0-9_-]*)?', '[redacted]', 'g'),
    'sb_(publishable|secret)_[a-zA-Z0-9_-]+', '[redacted]', 'g'),
    '(password|recovery[_ -]?code|token|api[_-]?key|signature)=[^&[:space:]"<>]+', '\1=[redacted]', 'gi'),
    'BEVI-([a-f0-9]{8}-){7}[a-f0-9]{8}', '[redacted]', 'gi'),
    '\m[a-f0-9]{64}\M', '[redacted]', 'gi');
$$;
revoke all on function private.scrub_app_error_text(text) from public,anon,authenticated;

commit;
