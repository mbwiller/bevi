import { ApiError, canonicalRetailCode, type BevSummary } from '@bevi/shared';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/api/client';
import { BevRow } from '@/components/BevRow';
import { Button } from '@/components/Button';
import { StateMessage } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Header } from '@/components/Header';
import { Skeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { BarcodeCamera } from '@/features/create-bev/BarcodeCamera';
import { normalizeBarcode } from '@/features/create-bev/barcodeCommon';
import { CatalogCorrection, useCanSuggest } from '@/features/discovery/CatalogCorrection';
import { useBack } from '@/lib/useBack';
import { spacing, type, useTheme } from '@/theme';
import { beginUsage, usageErrorCode } from '@/features/usage/events';

/** Catalog first, external product data only in creation after an explicit no-match action. */
export function ScanBevScreen() {
  const router = useRouter();
  const back = useBack();
  const { colors } = useTheme();
  const [code, setCode] = useState('');
  const [camera, setCamera] = useState(true);
  const [cameraError, setCameraError] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const canSuggest = useCanSuggest();
  const [review, setReview] = useState<string>();
  const [matches, setMatches] = useState<BevSummary[] | null>(null);
  const request = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const lastCode = useRef('');
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      request.current?.abort();
    };
  }, []);
  function reset() {
    setReview(undefined);
    request.current?.abort();
    request.current = null;
    setMatches(null);
    setError(null);
    setBusy(false);
  }
  async function open(bevId: string, controller = new AbortController()) {
    request.current?.abort();
    request.current = controller;
    setBusy(true);
    setError(null);
    try {
      const bev = await api.bevs.get(bevId);
      if (!alive.current || controller.signal.aborted) return;
      router.replace(
        bev.myRanking
          ? { pathname: '/bev/[id]', params: { id: bev.id } }
          : { pathname: '/rank/[bevId]', params: { bevId: bev.id } },
      );
    } catch (e) {
      if (alive.current && !controller.signal.aborted) setError(e);
    } finally {
      if (alive.current && !controller.signal.aborted) setBusy(false);
    }
  }
  async function lookup(value: string) {
    reset();
    setCamera(false);
    setCameraError(false);
    setCode(value);
    const normalized = normalizeBarcode(value);
    if (!normalized) {
      setError(new ApiError('validation', 'Enter an 8, 12 or 13 digit barcode.'));
      return;
    }
    setCode(normalized);
    lastCode.current = normalized;
    const controller = new AbortController();
    request.current = controller;
    const emit = beginUsage(),
      started = Date.now();
    setBusy(true);
    try {
      if (!api.bevs.lookupBarcode)
        throw new ApiError('unknown', 'Barcode search is unavailable. Try again after updating Bevi.');
      const result = await api.bevs.lookupBarcode(normalized, controller.signal);
      if (!alive.current || controller.signal.aborted) return;
      emit('barcode', {
        ok: true,
        resultCount: Math.min(10000, result.length),
        durationMs: Math.min(120000, Math.max(0, Date.now() - started)),
      });
      setMatches(result);
      if (result.length === 1) {
        // Do not abort the active lookup when handing off to the detail read.
        request.current = null;
        await open(result[0]!.id, controller);
      }
    } catch (e) {
      if (alive.current && !controller.signal.aborted) {
        emit('barcode', {
          ok: false,
          resultCount: 0,
          errorCode: usageErrorCode(e),
          durationMs: Math.min(120000, Math.max(0, Date.now() - started)),
        });
        setError(e);
      }
    } finally {
      if (alive.current && !controller.signal.aborted) setBusy(false);
    }
  }
  if (review) {
    return (
      <SafeAreaView
        edges={['top', 'left', 'right', 'bottom']}
        style={[styles.fill, { backgroundColor: colors.surface }]}
      >
        <Header title="Match a barcode" />
        <CatalogCorrection
          key={review}
          onClose={() => setReview(undefined)}
          target={{
            kind: 'barcode',
            code: review,
            open: (drink) => {
              setReview(undefined);
              setMatches([drink]);
              void open(drink.id);
            },
          }}
        />
      </SafeAreaView>
    );
  }
  const eligible = canSuggest && matches?.length === 0 && canonicalRetailCode(code);
  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.fill, { backgroundColor: colors.surface }]}
    >
      <Header
        title="Scan barcode"
        onBack={() => {
          request.current?.abort();
          back();
        }}
      />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {camera ? (
          <BarcodeCamera
            onBarcode={(value) => void lookup(value)}
            onError={() => {
              setCamera(false);
              setCameraError(true);
            }}
          />
        ) : null}
        {cameraError ? (
          <Text style={[type.body, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
            Camera unavailable. Enter the barcode below or tap Scan again.
          </Text>
        ) : null}
        <TextField
          label="Barcode"
          type="numeric"
          value={code}
          maxLength={13}
          autoCapitalize="none"
          hint="Enter the 8, 12 or 13 digits under the barcode."
          onChange={(value) => {
            reset();
            setCode(value);
          }}
          onSubmit={(value) => void lookup(value)}
        />
        {matches === null ? (
          <Button loading={busy} disabled={busy || !code.trim()} onPress={() => void lookup(code)}>
            Find Bev
          </Button>
        ) : null}
        {!camera && !busy ? (
          <Button
            variant="outlined"
            onPress={() => {
              reset();
              setCameraError(false);
              setCamera(true);
            }}
          >
            Scan again
          </Button>
        ) : null}
        {busy ? (
          <View accessibilityLabel="Looking up barcode">
            <Skeleton variant="row" />
          </View>
        ) : null}
        {!busy && error ? (
          <ErrorState
            error={error}
            onRetry={() => {
              if (matches?.length === 1) void open(matches[0]!.id);
              else void lookup(code);
            }}
          />
        ) : null}
        {!busy && !error && matches?.length === 0 ? (
          <StateMessage
            icon="scan-barcode"
            title="No Bev found for this barcode"
            body={
              eligible
                ? 'Already on Bevi? Match this package to an existing drink to keep its ratings together.'
                : 'Add this drink to Bevi. You can enter its details if the product directory has no match.'
            }
          >
            {eligible ? (
              <Button variant="primary" block onPress={() => setReview(eligible)}>
                Match an existing drink
              </Button>
            ) : null}
            <Button
              variant={eligible ? 'ghost' : 'primary'}
              block
              onPress={() => router.replace({ pathname: '/add/new', params: { barcode: lastCode.current } })}
            >
              Add a new Bev
            </Button>
          </StateMessage>
        ) : null}
        {!busy && matches && matches.length > 1 ? (
          <>
            <Text style={[type.heading, { color: colors.text }]} accessibilityRole="header">
              Choose your Bev
            </Text>
            {matches.map((bev) => (
              <BevRow key={bev.id} bev={bev} showImage actions={false} onPress={() => void open(bev.id)} />
            ))}
          </>
        ) : null}
        <Button
          variant="ghost"
          onPress={() => {
            request.current?.abort();
            back();
          }}
        >
          Cancel
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({ fill: { flex: 1 }, body: { padding: spacing.gutter, gap: spacing.md } });
