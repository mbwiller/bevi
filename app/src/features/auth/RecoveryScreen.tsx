import { useMutation } from '@tanstack/react-query';
import { ApiError, isApiError, type RecoverAccountInput, type RecoveryCode } from '@bevi/shared';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useMe } from '@/api/hooks';
import { api } from '@/api/client';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { SettingsScreen, SettingsSection } from '@/features/settings/SettingsRow';
import { AuthScreen, FormError } from './AuthScreen';
import { spacing, type, useTheme } from '@/theme';
import { useBack } from '@/lib/useBack';

function capability() {
  if (!api.recovery) throw new ApiError('not_found', 'Account recovery is unavailable');
  return api.recovery;
}
export function RecoveryCodeScreen() {
  const { colors } = useTheme(),
    back = useBack();
  const [password, setPassword] = useState(''),
    [saved, setSaved] = useState<RecoveryCode | null>(null);
  const me = useMe(),
    owner = useRef(me.data?.id);
  useEffect(() => {
    if (owner.current && owner.current !== me.data?.id) {
      setPassword('');
      setSaved(null);
    }
    owner.current = me.data?.id;
  }, [me.data?.id]);
  const create = useMutation({
    mutationFn: ({ password }: { password: string; owner: string }) => capability().createCode(password),
    onSuccess: (code, variables) => {
      if (owner.current === variables.owner) {
        setSaved(code);
        setPassword('');
      }
    },
  });
  return (
    <SettingsScreen title="Recovery code">
      <SettingsSection>
        <View style={{ padding: spacing.gutter, gap: spacing.lg }}>
          {saved ? (
            <>
              <Text style={[type.body, { color: colors.textSecondary }]}>
                Save this code in a safe place. You will need it if you forget your password. You will not see it here
                again.
              </Text>
              <Text selectable accessibilityLabel="Your recovery code" style={[type.bodyLarge, { color: colors.text }]}>
                {saved.code}
              </Text>
              <Text
                style={[type.body, { color: colors.textSecondary }]}
              >{`Expires ${new Date(saved.expiresAt).toLocaleDateString()}`}</Text>
              <Button
                onPress={() => {
                  setSaved(null);
                  back();
                }}
              >
                I saved my code
              </Button>
            </>
          ) : (
            <>
              <Text style={[type.body, { color: colors.textSecondary }]}>
                Bevi uses usernames without email. Generate a code now so you can recover your account later. A new code
                replaces the previous one and expires after one year.
              </Text>
              <TextField
                label="Current password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={setPassword}
                editable={!create.isPending}
              />
              <FormError>
                {create.error
                  ? isApiError(create.error) && create.error.code === 'unauthorized'
                    ? 'Could not verify your current password. Try again.'
                    : create.error instanceof Error
                      ? create.error.message
                      : 'Could not generate a code. Try again.'
                  : null}
              </FormError>
              <Button
                loading={create.isPending}
                disabled={!password || !me.data?.id}
                onPress={() => {
                  if (me.data) create.mutate({ password, owner: me.data.id });
                }}
              >
                Generate recovery code
              </Button>
            </>
          )}
        </View>
      </SettingsSection>
    </SettingsScreen>
  );
}
export function RecoverAccountScreen() {
  const { colors } = useTheme(),
    router = useRouter();
  const [username, setUsername] = useState(''),
    [code, setCode] = useState(''),
    [password, setPassword] = useState(''),
    [confirm, setConfirm] = useState(''),
    [message, setMessage] = useState<string | null>(null),
    [done, setDone] = useState(false);
  const pending = useRef<RecoverAccountInput | null>(null);
  const recovery = useMutation({
    mutationFn: (input: RecoverAccountInput) => capability().resetPassword(input),
    onSuccess: () => {
      pending.current = null;
      setPassword('');
      setConfirm('');
      setCode('');
      setDone(true);
    },
    onError: (error) => {
      if (isApiError(error) && error.code !== 'network') {
        pending.current = null;
      }
      setMessage(
        error instanceof Error
          ? error.message
          : 'Recovery was not confirmed. Retry the same request within five minutes.',
      );
    },
  });
  const submit = () => {
    if (recovery.isPending) return;
    setMessage(null);
    if (!pending.current) {
      if (!username.trim() || !code.trim()) {
        setMessage('Enter your username and saved recovery code');
        return;
      }
      if (password.length < 8) {
        setMessage('Use at least 8 characters for your new password');
        return;
      }
      if (password !== confirm) {
        setMessage('The passwords do not match');
        return;
      }
      pending.current = {
        username: username.trim().toLowerCase(),
        code: code.trim(),
        newPassword: password,
        requestId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-recovery`,
      };
    }
    recovery.mutate(pending.current);
  };
  return (
    <AuthScreen>
      <Text style={[type.screenTitle, { color: colors.text }]}>Recover your account</Text>
      {done ? (
        <>
          <Text style={[type.body, { color: colors.textSecondary }]}>
            Password updated. Sign in with your new password, then save a new recovery code in Account settings.
          </Text>
          <Button onPress={() => router.replace('/sign-in')}>Sign in</Button>
        </>
      ) : (
        <>
          <Text style={[type.body, { color: colors.textSecondary }]}>
            Use the code you saved from Account settings. No email is needed.
          </Text>
          <Text style={[type.caption, { color: colors.textSecondary }]}>
            If you did not save a code, ask a Bevi founder for help.
          </Text>
          <TextField
            label="Username"
            prefix="@"
            value={username}
            onChange={setUsername}
            autoCapitalize="none"
            autoComplete="username"
            editable={!pending.current && !recovery.isPending}
          />
          <TextField
            label="Saved recovery code"
            type="password"
            value={code}
            onChange={setCode}
            autoCapitalize="none"
            autoComplete="off"
            editable={!pending.current && !recovery.isPending}
          />
          <TextField
            label="New password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            editable={!pending.current && !recovery.isPending}
          />
          <TextField
            label="Confirm new password"
            type="password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            editable={!pending.current && !recovery.isPending}
          />
          <FormError>{message}</FormError>
          {pending.current && message ? (
            <Text style={[type.body, { color: colors.textSecondary }]}>
              Retry keeps this same reset request. Try within five minutes. If the response was lost, you can also try
              signing in with the new password.
            </Text>
          ) : null}
          <Button loading={recovery.isPending} onPress={submit}>
            {pending.current && message ? 'Retry recovery' : 'Reset password'}
          </Button>
          <Button variant="ghost" disabled={recovery.isPending} onPress={() => router.replace('/sign-in')}>
            Back to sign in
          </Button>
        </>
      )}
    </AuthScreen>
  );
}
