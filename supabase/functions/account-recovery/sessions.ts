interface RevocationAuth {
  signInWithPassword(credentials: { email: string; password: string }): Promise<{
    data: { session: unknown };
    error: unknown;
  }>;
  signOut(options: { scope: 'global' }): Promise<{ error: unknown }>;
}

// The password is already changed. Don't abort the code reservation on a
// revocation failure, or log Auth errors (which may contain personal data).
export async function revokeResetSessions(
  email: string | undefined,
  password: string,
  createAuth: () => RevocationAuth,
  warn: (message: string) => void = console.warn,
): Promise<void> {
  let stage = 'missing_email';
  try {
    if (email) {
      stage = 'sign_in';
      const auth = createAuth();
      const { data, error } = await auth.signInWithPassword({ email, password });
      if (!error && data.session) {
        stage = 'global_sign_out';
        if (!(await auth.signOut({ scope: 'global' })).error) return;
      }
    }
  } catch {
    // Network exceptions use the same allowlisted warning as returned errors.
  }
  warn(JSON.stringify({ event: 'recovery_session_revocation_failed', stage }));
}
