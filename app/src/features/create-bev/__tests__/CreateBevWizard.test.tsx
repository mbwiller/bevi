import { draftEpoch, loadCreationDraft, saveCreationDraft, clearWorkDrafts } from '@/features/drafts/storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Linking, StyleSheet } from 'react-native';
import type { BarcodeProduct, BevSummary, NutritionPreview } from '@bevi/shared';

import { api } from '@/api/client';
import { controls } from '@/testing/fakeApi';
import { grabModalDismiss } from '@/testing/modalDismiss';
import { categoryById } from '@/lib/categories';
import { type } from '@/theme';

import { CreateBevWizard, DUPLICATES_DEBOUNCE_MS } from '../CreateBevWizard';
import { recogniseText } from '../textRecognition';
import { VISION_FIXTURES } from '../__fixtures__/visionFixtures';
import { CameraPermissionError, pickImage, preparePhoto, UnsupportedImageError } from '../photo';

const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: () => true, back: mockBack, replace: mockReplace, push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));

// The picker and the resize are native modules; the wizard sees what they would return: the native
// pipeline's JPEG bytes (photo.ts), never a Blob.
jest.mock('../BarcodeCamera', () => ({ BarcodeCamera: () => null }));
jest.mock('../textRecognition', () => ({ TEXT_RECOGNITION_AVAILABLE: true, recogniseText: jest.fn() }));

jest.mock('../photo', () => ({
  ...jest.requireActual('../photo'),
  pickImage: jest.fn(),
  preparePhoto: jest.fn(),
}));
const mockPick = pickImage as jest.MockedFunction<typeof pickImage>;
const mockPrepare = preparePhoto as jest.MockedFunction<typeof preparePhoto>;

configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(30000);
/** The FakeApi keeps a new photo 'processing' for 3 s; create waits for it with backoff. */
const READY_TIMEOUT = { timeout: 12000 };
let client: QueryClient;

/** What the native pipeline uploads: the re-encoded JPEG's bytes. */
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const asset = { uri: 'blob:photo', width: 3000, height: 4000, mimeType: 'image/jpeg' } as Awaited<ReturnType<typeof pickImage>>;

beforeEach(async () => {
  await clearWorkDrafts();
  (AccessibilityInfo.announceForAccessibility as jest.Mock).mockClear();
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  mockPick.mockResolvedValue(asset);
  let n = 0;
  mockPrepare.mockImplementation(async () => ({
    uri: `blob:prepared-${++n}`,
    file: JPEG_BYTES,
    mimeType: 'image/jpeg',
    width: 1200,
    height: 1600,
  }));
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  mockReplace.mockClear();
  mockBack.mockClear();
  mockPick.mockReset();
  mockPrepare.mockReset();
});

async function renderWizard(initialName?: string, initialBarcode?: string) {
  await render(
    <QueryClientProvider client={client}>
      <CreateBevWizard initialName={initialName} initialBarcode={initialBarcode} />
    </QueryClientProvider>,
  );
}

async function addPhoto() {
  await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));
  await screen.findByRole('button', { name: 'Retake' });
}

async function fillDetails({ name, brand, flavor, category }: { name: string; brand?: string; flavor?: string; category: string }) {
  await fireEvent.changeText(screen.getByLabelText('Name'), name);
  if (brand) await fireEvent.changeText(screen.getByLabelText('Brand or shop (optional)'), brand);
  if (flavor) await fireEvent.changeText(screen.getByLabelText('Flavor (optional)'), flavor);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose a category' }));
  await fireEvent.press(await screen.findByRole('button', { name: category }));
  await fireEvent.press(screen.getByText('Not sure, estimate it'));
}

/** A non-alcoholic fixture Bev the test user can see. */
async function existingBev(): Promise<BevSummary> {
  const page = await api.bevs.search({ q: 'cola', limit: 50 });
  const bev = page.items.find((b) => !categoryById(b.categoryId).isAlcoholic);
  if (!bev) throw new Error('no fixture Bev');
  return bev;
}

it('walks photo → details → "Looks new" → create, uploading in the background, then replaces to the ranking flow', async () => {
  const upload = jest.spyOn(api.media, 'upload');
  const create = jest.spyOn(api.bevs, 'create');
  await renderWizard();
  expect(screen.getByText('Step 1 of 3')).toBeTruthy();

  // Next without a photo says what to do.
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Add a photo of the Bev.')).toBeTruthy();

  await addPhoto();
  expect(mockPick).toHaveBeenCalledWith('camera');
  // Uploaded as soon as it was chosen, before the details.
  await waitFor(() => expect(upload).toHaveBeenCalledWith({ kind: 'bev-photo', file: JPEG_BYTES, mimeType: 'image/jpeg' }));
  // Bytes, never a Blob: a React Native Blob uploads as an empty object.
  expect(upload.mock.calls[0]![0].file).not.toBeInstanceOf(Blob);

  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Step 2 of 3')).toBeTruthy();

  // Required fields.
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Enter a name.')).toBeTruthy();
  expect(screen.getByText('Choose a category.')).toBeTruthy();
  expect(screen.getByText('Choose a price, or "Not sure".')).toBeTruthy();

  await fillDetails({ name: 'Qzx Glimmer Tonic', brand: 'Nowhere Co', category: 'Soda' });
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Step 3 of 3')).toBeTruthy();
  await screen.findByText('Looks new');

  await fireEvent.press(screen.getByRole('button', { name: 'Add and rank it' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
  const made = await create.mock.results.at(-1)!.value;
  expect(create.mock.calls.at(-1)![0]).toMatchObject({
    name: 'Qzx Glimmer Tonic',
    brand: 'Nowhere Co',
    categoryId: 'soda',
    priceTier: null,
    priceEstimated: true,
  });
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/rank/[bevId]', params: { bevId: made.id, entry: 'created' } });
});

it('prefills an unknown catalog scan from product metadata without replacing typed fields', async () => {
  jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue({ barcode: '87654321', name: 'Scan fixture soda',
    brand: 'Scan fixture brand', categoryId: 'soda', nutrition: null });
  await renderWizard('', '87654321');
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(screen.getByLabelText('Name').props.value).toBe('Scan fixture soda'));
  expect(screen.getByLabelText('Brand or shop (optional)').props.value).toBe('Scan fixture brand');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'My corrected name');
  expect(screen.getByLabelText('Name').props.value).toBe('My corrected name');
});

it('permits manual creation and retains a scan code when outside metadata is unavailable', async () => {
  jest.spyOn(api.nutrition!, 'lookupProduct').mockRejectedValue(new Error('Directory unavailable'));
  const create = jest.spyOn(api.bevs, 'create');
  await renderWizard('', '87654321');
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({ name: 'Manual scanned fixture soda', category: 'Soda' });
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('Looks new');
  await fireEvent.press(await screen.findByRole('button', { name: 'Add and rank it' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/rank/[bevId]' })), READY_TIMEOUT);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ barcode: '87654321', name: 'Manual scanned fixture soda' }));
});

it('shows "Processing photo…" and retries create while the photo is not ready', async () => {
  const create = jest.spyOn(api.bevs, 'create');
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({ name: 'Qzx Slow Photo Soda', category: 'Soda' });
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('Looks new');
  await fireEvent.press(screen.getByRole('button', { name: 'Add and rank it' }));

  await screen.findByText('Processing photo…');
  expect(create).toHaveBeenCalled();
  await expect(create.mock.results[0]!.value).rejects.toMatchObject({ code: 'validation', detail: { reason: 'asset_not_ready' } });

  await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
  expect(create.mock.calls.length).toBeGreaterThan(1);
});

it('"Did you mean…?" lists likely duplicates; choosing one goes to rank it without creating', async () => {
  const bev = await existingBev();
  const create = jest.spyOn(api.bevs, 'create');
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({ name: bev.name, category: categoryById(bev.categoryId).label });
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));

  await screen.findByText('Did you mean…?');
  await fireEvent.press(await screen.findByLabelText(`Rank ${bev.name}`));
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/rank/[bevId]', params: { bevId: bev.id } });
  expect(create).not.toHaveBeenCalled();
});

it('an exact duplicate (conflict) offers the existing Bev', async () => {
  const bev = await existingBev();
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({
    name: bev.name,
    brand: bev.brand ?? undefined,
    flavor: bev.flavor ?? undefined,
    category: categoryById(bev.categoryId).label,
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'No, mine is different' }));

  await screen.findByText("It's already on Bevi", {}, READY_TIMEOUT);
  await screen.findByRole('button', { name: bev.name });
  await fireEvent.press(screen.getByRole('button', { name: 'Rank it' }));
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/rank/[bevId]', params: { bevId: bev.id } });
});

it('a network failure on create keeps the form and Retry sends it again', async () => {
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({ name: 'Qzx Offline Fizz', category: 'Soda' });
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('Looks new');
  controls.failNext('network', 'bevs.create');
  await fireEvent.press(screen.getByRole('button', { name: 'Add and rank it' }));

  await screen.findByText(/You're offline/);
  expect(mockReplace).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
});

it('cancelling the picker stays on the photo step with nothing chosen', async () => {
  mockPick.mockResolvedValue(null);
  const upload = jest.spyOn(api.media, 'upload');
  await renderWizard();
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await waitFor(() => expect(mockPick).toHaveBeenCalledWith('library'));
  expect(screen.getByRole('button', { name: 'Choose photo' })).toBeTruthy();
  expect(screen.getByText('Step 1 of 3')).toBeTruthy();
  expect(upload).not.toHaveBeenCalled();
  expect(mockPrepare).not.toHaveBeenCalled();
});

it('a refused camera says how to turn it on, Open Settings opens Settings, and the photo step is unchanged', async () => {
  mockPick.mockRejectedValueOnce(new CameraPermissionError(false));
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  const upload = jest.spyOn(api.media, 'upload');
  await renderWizard();
  await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));
  await screen.findByText('Bevi needs the camera to take a photo. Turn it on in Settings, or choose a photo.');
  expect(mockPrepare).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  expect(screen.getByText('Step 1 of 3')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Open Settings to allow the camera' }));
  expect(openSettings).toHaveBeenCalledTimes(1);

  // Choosing from the library instead clears the line and carries on as usual.
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await screen.findByRole('button', { name: 'Retake' });
  expect(screen.queryByText(/Turn it on in Settings/)).toBeNull();
  await waitFor(() => expect(upload).toHaveBeenCalledWith(expect.objectContaining({ kind: 'bev-photo', file: JPEG_BYTES })));
});

it('a refused camera on Retake keeps the photo already chosen', async () => {
  await renderWizard();
  await addPhoto();
  mockPick.mockRejectedValueOnce(new CameraPermissionError(false));
  await fireEvent.press(screen.getByRole('button', { name: 'Retake' }));
  await screen.findByRole('button', { name: 'Open Settings to allow the camera' });
  expect(screen.getByRole('button', { name: 'Retake' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Step 2 of 3')).toBeTruthy();
});

it('a camera refused while a chosen photo is still being prepared keeps its line once the upload starts', async () => {
  let finish: () => void = () => undefined;
  mockPrepare.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ uri: 'blob:prepared-slow', file: JPEG_BYTES, mimeType: 'image/jpeg', width: 1200, height: 1600 });
      }),
  );
  const upload = jest.spyOn(api.media, 'upload');
  await renderWizard();
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await waitFor(() => expect(mockPrepare).toHaveBeenCalledTimes(1));

  mockPick.mockRejectedValueOnce(new CameraPermissionError(false));
  await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));
  await screen.findByText(/Turn it on in Settings/);

  await act(async () => finish());
  await waitFor(() => expect(upload).toHaveBeenCalledWith(expect.objectContaining({ kind: 'bev-photo', file: JPEG_BYTES })));
  await screen.findByRole('button', { name: 'Retake' });
  expect(screen.getByText(/Turn it on in Settings/)).toBeTruthy();
});

it('a picker that fails to open says so instead of throwing', async () => {
  mockPick.mockRejectedValueOnce(new Error('picker unavailable'));
  await renderWizard();
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await screen.findByText("Bevi couldn't open that. Try again.");
  expect(screen.queryByRole('button', { name: 'Open Settings to allow the camera' })).toBeNull();
  expect(mockPrepare).not.toHaveBeenCalled();
});

it('closing with something entered asks before discarding; with nothing entered it just closes', async () => {
  await renderWizard();
  await fireEvent.press(screen.getAllByLabelText('Close')[0]!);
  expect(mockBack).toHaveBeenCalledTimes(1);

  await addPhoto();
  await fireEvent.press(screen.getAllByLabelText('Close')[0]!);
  await screen.findByText('Discard this Bev?');
  await fireEvent.press(screen.getByRole('button', { name: 'Keep editing' }));
  expect(mockBack).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getAllByLabelText('Close')[0]!);
  const discard = await screen.findByRole('button', { name: 'Discard' });
  const dismiss = grabModalDismiss();
  await fireEvent.press(discard);
  // Closing, not closed: leaving now would pop the screen under a Modal that is still presented.
  expect(mockBack).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByText('Discard this Bev?')).toBeNull());
  expect(mockBack).toHaveBeenCalledTimes(1);
  await act(() => dismiss());
  expect(mockBack).toHaveBeenCalledTimes(2);
});

it('the category sheet hides alcoholic categories for an under-21 account', async () => {
  controls.signInAs('minor_user');
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Choose a category' }));
  await screen.findByRole('button', { name: 'Soda' });
  expect(screen.getByRole('button', { name: 'Milk' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Beer' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Wine' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Hard seltzer' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Cider' })).toBeNull();
});

it('the category sheet offers Hard seltzer and Cider, so neither has to go under spirits', async () => {
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Choose a category' }));
  expect(await screen.findByRole('button', { name: 'Hard seltzer' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Cider' }));
  expect(await screen.findByLabelText('Category, Cider')).toBeTruthy();
});

it('revokes the preview URL when the photo is replaced, and on unmount', async () => {
  const revoke = jest.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  await renderWizard();
  await addPhoto();
  expect(revoke).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Retake' }));
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:prepared-1'));
  expect(revoke).not.toHaveBeenCalledWith('blob:prepared-2');
  await screen.unmount();
  expect(revoke).toHaveBeenCalledWith('blob:prepared-2');
});

it('Next waits while the photo is being prepared', async () => {
  let finish!: () => void;
  mockPrepare.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ uri: 'blob:slow', file: JPEG_BYTES, mimeType: 'image/jpeg', width: 10, height: 10 });
      }),
  );
  await renderWizard();
  await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled());
  finish();
  await screen.findByRole('button', { name: 'Retake' });
  expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
});

it("an image that can't be read says so and is never uploaded", async () => {
  mockPrepare.mockRejectedValueOnce(new UnsupportedImageError());
  const upload = jest.spyOn(api.media, 'upload');
  await renderWizard();
  await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));
  await screen.findByText("Bevi can't read that image. Try a JPEG or PNG.");
  expect(screen.queryByRole('button', { name: 'Retry upload' })).toBeNull();
  expect(upload).not.toHaveBeenCalled();
});

it('hints at the category the likely matches share, and "Use Energy" sets it without changing it on its own', async () => {
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));

  // The 2026-11-09 incident: a Red Bull filed as a Sports drink. The catalog's Red Bulls are all Energy.
  await fillDetails({ name: 'Red Bull', category: 'Sports drink' });
  expect(screen.getByLabelText('Category, Sports drink')).toBeTruthy();

  await screen.findByText('Most Bevs like this are filed under Energy.');
  // Never automatic: still the chosen category.
  expect(screen.getByLabelText('Category, Sports drink')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Use Energy as the category' }));
  expect(screen.getByLabelText('Category, Energy')).toBeTruthy();
  expect(screen.queryByText('Most Bevs like this are filed under Energy.')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Use Energy as the category' })).toBeNull();

  // Stays gone once the matches are re-fetched with the new category.
  await new Promise((r) => setTimeout(r, DUPLICATES_DEBOUNCE_MS + 200));
  expect(screen.queryByText(/Most Bevs like this are/)).toBeNull();
});

// BEV-7: "1 Bev like this is already on Bevi." appeared and disappeared under Name with every lookup, so Brand
// and the fields below jumped while they were being typed in. jest has no layout engine, so this checks what
// keeps them still: the hint's line is there, one caption line tall, before, during and after the hint.
it('keeps the line under Name open whether or not the "already on Bevi" hint is showing', async () => {
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  const line = () => screen.getByTestId(`${screen.getByLabelText('Name').props.id}-msg`, { includeHiddenElements: true });
  const held = () => expect(StyleSheet.flatten(line().props.style)).toMatchObject({ minHeight: type.caption.lineHeight });

  // Nothing typed: no hint, the line already holds its place.
  expect(screen.queryByText(/already on Bevi/)).toBeNull();
  held();

  await fireEvent.changeText(screen.getByLabelText('Name'), 'Red Bull');
  expect(await screen.findByText(/already on Bevi/)).toBe(line());
  held();

  // A name nothing matches: the hint goes, the line stays.
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Zzyzx Qwv');
  await waitFor(() => expect(screen.queryByText(/already on Bevi/)).toBeNull());
  held();
});

// BEV-7, the other half: every keystroke is a new query key, so without `keepPrevious` `data` falls to
// `undefined` between lookups and everything it feeds -- the "already on Bevi" hint and the category hint
// row -- unmounts and remounts, shifting the fields under the keyboard.
//
// Both tests below hold the next lookup open rather than racing it: with zero latency the in-flight
// window is otherwise too short to observe, and a test that cannot fail is not a regression test.
/** Replaces the next duplicates lookup with a promise this test resolves by hand. */
function holdNextLookup() {
  let release!: (rows: BevSummary[]) => void;
  const held = new Promise<BevSummary[]>((resolve) => {
    release = resolve;
  });
  jest.spyOn(api.bevs, 'findLikelyDuplicates').mockReturnValueOnce(held);
  return (rows: BevSummary[] = []) => release(rows);
}

it('keeps the "already on Bevi" hint on screen while the next lookup is still in flight', async () => {
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));

  await fireEvent.changeText(screen.getByLabelText('Name'), 'Red Bull');
  await screen.findByText(/already on Bevi/);

  const release = holdNextLookup();
  // A genuinely different name, so the query key changes and a new lookup starts.
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Red Bull Sugarfree');
  await waitFor(() => expect(api.bevs.findLikelyDuplicates).toHaveBeenCalled(), { timeout: 5000 });

  // Without keepPrevious the hint is gone here, taking its line and the fields' position with it.
  expect(screen.getByText(/already on Bevi/)).toBeTruthy();
  release([]);
});

// The kept answer is only for a lookup that is coming. Below three characters there is none, so the last
// one must go: otherwise "4 Bevs like this are already on Bevi." stays under a shortened or emptied Name.
it.each([
  ['shortened below three characters', 'Re'],
  ['cleared', ''],
])('drops the "already on Bevi" hint once the name is %s', async (_case, shorter) => {
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));

  await fireEvent.changeText(screen.getByLabelText('Name'), 'Red Bull');
  await screen.findByText(/already on Bevi/);

  await fireEvent.changeText(screen.getByLabelText('Name'), shorter);
  await waitFor(() => expect(screen.queryByText(/already on Bevi/)).toBeNull(), { timeout: DUPLICATES_DEBOUNCE_MS + 3000 });
});

// The other side of that trade: step 3 decides "is this already on Bevi?", so it must never answer with
// the previous name's matches. It waits, visibly, instead.
it('the duplicates step waits with "Checking Bevi…" instead of showing the previous name\'s matches', async () => {
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));

  // Settle a lookup that found matches, so there is a previous answer available to leak.
  await fillDetails({ name: 'Red Bull', category: 'Energy' });
  await screen.findByText(/already on Bevi/);

  const release = holdNextLookup();
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Zzyzx Qwv Nonesuch');
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));

  // Step 3's own lookup is in flight: it must show its waiting state, not the Red Bull matches.
  expect(await screen.findByText('Checking Bevi…')).toBeTruthy();
  expect(screen.queryByText('Did you mean…?')).toBeNull();
  release([]);
  await screen.findByText('Looks new', {}, READY_TIMEOUT);
});

it('shows no category hint when the chosen category already matches the likely matches', async () => {
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({ name: 'Red Bull', category: 'Energy' });
  await screen.findByText(/already on Bevi/);
  expect(screen.queryByText(/Most Bevs like this are/)).toBeNull();
});

it('keeps confirmed barcode nutrition across steps and persists it with the new Bev', async () => {
  const nutrition = {
    barcode: '012345678901', productName: 'Test water', basis: 'Per serving (355 ml)',
    calories: 0, fatGrams: null, carbohydrateGrams: 0, sugarGrams: 0, proteinGrams: null,
    sodiumMg: 4, sourceUrl: 'https://world.openfoodfacts.org/product/012345678901', source: 'openfoodfacts' as const,
  };
  jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue({ barcode: nutrition.barcode, name: 'Test water', brand: null, categoryId: 'water', nutrition });
  const create = jest.spyOn(api.bevs, 'create');
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({ name: 'Qzx Glimmer LabDrink', brand: 'Nowhere Co', category: 'Water' });
  await fireEvent.press(screen.getByLabelText('Scan barcode to fill in details'));
  await fireEvent.changeText(screen.getByLabelText('Or enter barcode digits'), nutrition.barcode);
  await fireEvent.press(screen.getByLabelText('Look up entered barcode'));
  await fireEvent.press(await screen.findByLabelText('Use this nutrition label'));
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('Looks new');
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(screen.getByText('Nutrition added to this Bev.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Add and rank it' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
  expect(create.mock.calls.at(-1)![0].nutrition).toEqual(nutrition);
  const made = await create.mock.results.at(-1)!.value;
  expect((await api.bevs.get(made.id)).nutrition).toEqual(nutrition);
});

it('takes the label photo with the camera from the details step, and sends it with the Bev', async () => {
  const create = jest.spyOn(api.bevs, 'create');
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({ name: 'Qzx Camera Label Soda', category: 'Soda' });
  mockPick.mockClear();
  await fireEvent.press(screen.getByLabelText('Take label photo'));
  await waitFor(() => expect(mockPick).toHaveBeenCalledWith('camera'));
  await screen.findByLabelText('Retake label photo');
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('Looks new');
  await fireEvent.press(await screen.findByRole('button', { name: 'Add and rank it' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
  expect(create.mock.calls.at(-1)![0].labelAssetId).toEqual(expect.any(String));
});

it('reads a label photo on the device, keeps the typed name over the placeholder, and persists it as a label read', async () => {
  jest.mocked(recogniseText).mockResolvedValue(VISION_FIXTURES['bai-kula-watermelon']!);
  const create = jest.spyOn(api.bevs, 'create');
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({ name: 'Qzx Glimmer Citrus Soda', brand: 'Nowhere Co', category: 'Soda' });
  // Add the label photo, then read it from the details step.
  await fireEvent.press(screen.getByLabelText('Add label photo'));
  await fireEvent.press(await screen.findByLabelText('Read nutrition from the label photo'));
  await waitFor(() => expect(recogniseText).toHaveBeenCalledWith(expect.any(String)));
  // Nothing is attached until the person confirms.
  expect(await screen.findByText(/read from your photo\. Check them against the package/)).toBeTruthy();
  await fireEvent.press(await screen.findByLabelText('Use this nutrition label', {}, { timeout: 8000 }));
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('Looks new'); // the duplicate check settles before Add is enabled
  await fireEvent.press(await screen.findByRole('button', { name: 'Add and rank it' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
  const sent = create.mock.calls.at(-1)![0];
  expect(sent.labelAssetId).toEqual(expect.any(String));
  expect(sent.nutrition).toMatchObject({ source: 'label-ocr', barcode: null, sourceUrl: null, productName: 'Qzx Glimmer Citrus Soda' });
  const made = await create.mock.results.at(-1)!.value;
  expect((await api.bevs.get(made.id)).nutrition).toEqual(sent.nutrition);
});

it('tells the person when the migration fallback creates the Bev without nutrition and requires acknowledgment', async () => {
  const nutrition = {
    barcode: '012345678901', productName: 'Test water', basis: 'Per serving (355 ml)',
    calories: 0, fatGrams: null, carbohydrateGrams: 0, sugarGrams: 0, proteinGrams: null,
    sodiumMg: 4, sourceUrl: 'https://world.openfoodfacts.org/product/012345678901', source: 'openfoodfacts' as const,
  };
  jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue({ barcode: nutrition.barcode, name: 'Test water', brand: null, categoryId: 'water', nutrition });
  const create = api.bevs.create.bind(api.bevs);
  const createSpy = jest.spyOn(api.bevs, 'create').mockImplementation(async (input) => {
    const { nutrition: _dropped, ...withoutNutrition } = input;
    return create(withoutNutrition);
  });
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({ name: 'Qzx Glimmer Manual Fallback', brand: 'Nowhere Co', category: 'Water' });
  await fireEvent.press(screen.getByLabelText('Scan barcode to fill in details'));
  await fireEvent.changeText(screen.getByLabelText('Or enter barcode digits'), nutrition.barcode);
  await fireEvent.press(screen.getByLabelText('Look up entered barcode'));
  await fireEvent.press(await screen.findByLabelText('Use this nutrition label'));
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add and rank it' })).toBeEnabled(), READY_TIMEOUT);
  await fireEvent.press(screen.getByRole('button', { name: 'Add and rank it' }));

  await waitFor(() => expect(createSpy).toHaveBeenCalled(), READY_TIMEOUT);
  expect(createSpy.mock.calls.at(-1)![0].nutrition).toEqual(nutrition);
  expect(await screen.findByText(/Your Bev was added, but we couldn’t save its nutrition label\. Continue without nutrition\?/, {}, READY_TIMEOUT)).toBeTruthy();
  expect(mockReplace).not.toHaveBeenCalled();
  const created = await createSpy.mock.results.at(-1)!.value;
  expect(created.nutrition).toBeNull();
  const callsBeforeContinue = createSpy.mock.calls.length;
  expect(screen.getByRole('button', { name: 'Continue without nutrition' })).toBeEnabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Continue without nutrition' }));
  // Still a Bev that was just created, so it carries `entry: 'created'` like any other.
  expect(mockReplace).toHaveBeenCalledWith({
    pathname: '/rank/[bevId]',
    params: { bevId: created.id, entry: 'created' },
  });
  expect(createSpy).toHaveBeenCalledTimes(callsBeforeContinue);
});

describe('a barcode scan fills in the details', () => {
  const LABEL: NutritionPreview & { barcode: string } = {
    barcode: '012345678901', productName: 'Qzx Scanned Seltzer', basis: 'Per serving (355 ml)',
    calories: 0, fatGrams: null, carbohydrateGrams: 0, sugarGrams: 0, proteinGrams: null,
    sodiumMg: 4, sourceUrl: 'https://world.openfoodfacts.org/product/012345678901', source: 'openfoodfacts',
  };
  const found = (over: Partial<BarcodeProduct> = {}): BarcodeProduct => ({
    barcode: LABEL.barcode, name: 'Qzx Scanned Seltzer', brand: 'Nowhere Co', categoryId: 'sparkling_water', nutrition: LABEL, ...over,
  });
  const HINT = 'Scan the barcode to fill in the details and nutrition.';

  async function toDetails(initialName?: string) {
    await renderWizard(initialName);
    await addPhoto();
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  }
  async function scan() {
    await fireEvent.press(screen.getByLabelText('Scan barcode to fill in details'));
    await fireEvent.changeText(screen.getByLabelText('Or enter barcode digits'), LABEL.barcode);
    await fireEvent.press(screen.getByLabelText('Look up entered barcode'));
  }
  const field = (label: string) => screen.getByLabelText(label).props.value as string;

  it('fills the name, brand and category from the product, leaves the price to the person, and creates the Bev from them', async () => {
    const lookup = jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue(found());
    const create = jest.spyOn(api.bevs, 'create');
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const scanSaid = () => said.mock.calls.filter(([text]) => /from the barcode/.test(text));
    await toDetails();
    expect(screen.getByText(HINT)).toBeTruthy();
    await scan();

    expect(await screen.findByText('Filled in the name, brand and category from the barcode. Check them before you continue. Confirm the nutrition label below.')).toBeTruthy();
    expect(lookup).toHaveBeenCalledWith(LABEL.barcode, expect.anything());
    expect(field('Name')).toBe('Qzx Scanned Seltzer');
    expect(field('Brand or shop (optional)')).toBe('Nowhere Co');
    expect(field('Flavor (optional)')).toBe('');
    expect(screen.getByRole('button', { name: 'Category, Sparkling water' })).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close barcode scanner'));

    // The product database has no price: that one is still asked for.
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Choose a price, or "Not sure".')).toBeTruthy();
    expect(screen.queryByText('Enter a name.')).toBeNull();
    expect(screen.queryByText('Choose a category.')).toBeNull();
    await fireEvent.press(screen.getByText('Not sure, estimate it'));

    // Nutrition is attached by confirming it, and the notice stops asking once it is.
    await fireEvent.press(screen.getByLabelText('Use this nutrition label'));
    expect(screen.getByText('Filled in the name, brand and category from the barcode. Check them before you continue.')).toBeTruthy();
    // VoiceOver hears the scan once, as it happens: not again when the line loses its last sentence.
    expect(scanSaid()).toEqual([['Filled in the name, brand and category from the barcode. Check them before you continue. Confirm the nutrition label below.']]);

    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Looks new');
    await fireEvent.press(screen.getByRole('button', { name: 'Add and rank it' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
    expect(create.mock.calls.at(-1)![0]).toMatchObject({
      name: 'Qzx Scanned Seltzer', brand: 'Nowhere Co', categoryId: 'sparkling_water', priceTier: null, priceEstimated: true, nutrition: LABEL,
    });
    expect(create.mock.calls.at(-1)![0]).not.toHaveProperty('flavor');
  });

  it('replaces the name carried over from search, and nothing the person typed', async () => {
    const lookup = jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue(found());
    await toDetails('seltzer');
    expect(field('Name')).toBe('seltzer');
    await fireEvent.changeText(screen.getByLabelText('Brand or shop (optional)'), 'Corner Shop');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a category' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Water' }));
    await scan();

    expect(await screen.findByText(/^Filled in the name from the barcode\. Check it before you continue\./)).toBeTruthy();
    expect(field('Name')).toBe('Qzx Scanned Seltzer');
    expect(field('Brand or shop (optional)')).toBe('Corner Shop');
    expect(screen.getByRole('button', { name: 'Category, Water' })).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close barcode scanner'));

    // Once the name is the person's own too, a scan has nothing left to fill.
    await fireEvent.changeText(screen.getByLabelText('Name'), 'My Seltzer');
    lookup.mockResolvedValue(found({ name: 'Another Drink', brand: 'Another Brand', categoryId: 'soda' }));
    await scan();
    expect(await screen.findByText(/^The barcode had nothing to add to your details\./)).toBeTruthy();
    expect(field('Name')).toBe('My Seltzer');
    expect(field('Brand or shop (optional)')).toBe('Corner Shop');
    expect(screen.getByRole('button', { name: 'Category, Water' })).toBeTruthy();
  });

  it('a second scan replaces what the first one filled in, so two products are never mixed', async () => {
    const lookup = jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue(found());
    const create = jest.spyOn(api.bevs, 'create');
    await toDetails();
    await scan();
    await fireEvent.press(await screen.findByLabelText('Use this nutrition label'));
    await fireEvent.press(screen.getByLabelText('Close barcode scanner'));

    // The wrong can was scanned first. The right one lists no brand and a category of its own.
    const OTHER: NutritionPreview = { ...LABEL, barcode: '098765432109', productName: 'Qzx Other Glimmer', calories: 150, sourceUrl: 'https://world.openfoodfacts.org/product/098765432109' };
    lookup.mockResolvedValue({ barcode: '098765432109', name: 'Qzx Other Glimmer', brand: null, categoryId: 'soda', nutrition: OTHER });
    await scan();
    expect(await screen.findByText('Filled in the name and category from the barcode. Check them before you continue. Confirm the nutrition label below.')).toBeTruthy();
    expect(field('Name')).toBe('Qzx Other Glimmer');
    expect(field('Brand or shop (optional)')).toBe('');
    expect(screen.getByRole('button', { name: 'Category, Soda' })).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close barcode scanner'));

    // The first can's label is no longer attached; the second's is, once confirmed.
    await fireEvent.press(screen.getByLabelText('Use this nutrition label'));
    await fireEvent.press(screen.getByText('Not sure, estimate it'));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Looks new');
    await fireEvent.press(screen.getByRole('button', { name: 'Add and rank it' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
    expect(create.mock.calls.at(-1)![0]).toMatchObject({ name: 'Qzx Other Glimmer', categoryId: 'soda', nutrition: OTHER });
    expect(create.mock.calls.at(-1)![0]).not.toHaveProperty('brand');
  });

  it('keeps a scanned label that is still waiting to be confirmed across the duplicate check and back', async () => {
    jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue(found());
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await toDetails();
    await scan();
    await screen.findByLabelText('Use this nutrition label');
    await fireEvent.press(screen.getByLabelText('Close barcode scanner'));
    await fireEvent.press(screen.getByText('Not sure, estimate it'));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Looks new');
    said.mockClear();
    await fireEvent.press(screen.getByLabelText('Back'));

    expect(screen.getByText('Filled in the name, brand and category from the barcode. Check them before you continue. Confirm the nutrition label below.')).toBeTruthy();
    expect(screen.getByText('Nutrition Facts')).toBeTruthy();
    expect(screen.getByLabelText('Use this nutrition label')).toBeTruthy();
    // Coming back is not a scan: nothing is said again.
    expect(said.mock.calls.filter(([text]) => /from the barcode/.test(text))).toEqual([]);

    await fireEvent.press(screen.getByLabelText('Remove scanned nutrition'));
    expect(screen.getByText('Filled in the name, brand and category from the barcode. Check them before you continue.')).toBeTruthy();
    expect(screen.queryByText('Nutrition Facts')).toBeNull();
  });

  it('fills in an alcoholic category for someone who can see it', async () => {
    jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue(found({ name: 'Qzx Lager', categoryId: 'beer' }));
    await toDetails();
    await scan();
    expect(await screen.findByText(/^Filled in the name, brand and category from the barcode\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Category, Beer' })).toBeTruthy();
  });

  describe('a product in a category the person cannot see', () => {
    const BEER_LABEL: NutritionPreview = { ...LABEL, barcode: '055555555555', productName: 'Qzx Lager', calories: 110, sourceUrl: 'https://world.openfoodfacts.org/product/055555555555' };
    const lager = () => found({ barcode: '055555555555', name: 'Qzx Lager', brand: 'Qzx Brewing', categoryId: 'beer', nutrition: BEER_LABEL });
    const NOT_FOUND = "Bevi doesn't know that barcode. Try another, or close this and enter the details yourself.";

    it('fills in nothing and reads as a barcode Bevi does not know', async () => {
      controls.signInAs('minor_user');
      jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue(lager());
      const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      said.mockClear();
      await toDetails();
      await scan();
      expect(await screen.findByText(NOT_FOUND)).toBeTruthy();
      expect(field('Name')).toBe('');
      expect(field('Brand or shop (optional)')).toBe('');
      expect(screen.getByRole('button', { name: 'Choose a category' })).toBeTruthy();
      expect(screen.getByText(HINT)).toBeTruthy();
      expect(screen.queryByText(/from the barcode/)).toBeNull();
      expect(screen.queryByText('Nutrition Facts')).toBeNull();
      expect(screen.queryByLabelText('Use this nutrition label')).toBeNull();
      expect(said.mock.calls.filter(([text]) => /from the barcode/.test(text))).toEqual([]);
    });

    it('leaves what an earlier scan of a soft drink filled in as it was', async () => {
      controls.signInAs('minor_user');
      const lookup = jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue(found());
      const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      await toDetails();
      await scan();
      await fireEvent.press(await screen.findByLabelText('Use this nutrition label'));
      await fireEvent.press(screen.getByLabelText('Close barcode scanner'));
      said.mockClear();

      lookup.mockResolvedValue(lager());
      await scan();
      expect(await screen.findByText(NOT_FOUND)).toBeTruthy();
      expect(field('Name')).toBe('Qzx Scanned Seltzer');
      expect(field('Brand or shop (optional)')).toBe('Nowhere Co');
      expect(screen.getByRole('button', { name: 'Category, Sparkling water' })).toBeTruthy();
      expect(screen.queryByLabelText('Use this nutrition label')).toBeNull();
      expect(said.mock.calls.filter(([text]) => /from the barcode/.test(text))).toEqual([]);
      await fireEvent.press(screen.getByLabelText('Close barcode scanner'));

      // The seltzer's label is still the one attached, and the seltzer is what gets created.
      const create = jest.spyOn(api.bevs, 'create');
      await fireEvent.press(screen.getByText('Not sure, estimate it'));
      await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
      await screen.findByText('Looks new');
      await fireEvent.press(screen.getByRole('button', { name: 'Add and rank it' }));
      await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
      expect(create.mock.calls.at(-1)![0]).toMatchObject({ name: 'Qzx Scanned Seltzer', brand: 'Nowhere Co', categoryId: 'sparkling_water', nutrition: LABEL });
    });

    it('still fills in name and brand when the product has no category', async () => {
      controls.signInAs('minor_user');
      jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue(found({ name: 'Qzx Mystery', categoryId: null }));
      await toDetails();
      await scan();
      expect(await screen.findByText(/^Filled in the name and brand from the barcode\. Check them before you continue\./)).toBeTruthy();
      expect(field('Name')).toBe('Qzx Mystery');
      expect(field('Brand or shop (optional)')).toBe('Nowhere Co');
      expect(screen.getByRole('button', { name: 'Choose a category' })).toBeTruthy();
    });
  });

  it('fills in a product that lists no nutrition, closes the scanner, and drops a label scanned before it', async () => {
    const lookup = jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue(found({ name: null, brand: null, categoryId: null }));
    await toDetails();
    await scan();
    await fireEvent.press(await screen.findByLabelText('Use this nutrition label'));
    expect(screen.getByText('Nutrition added to this Bev.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close barcode scanner'));

    lookup.mockResolvedValue(found({ nutrition: null }));
    await scan();
    expect(await screen.findByText('Filled in the name, brand and category from the barcode. Check them before you continue. No nutrition is listed for it.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByLabelText('Close barcode scanner')).toBeNull());
    expect(screen.queryByText('Nutrition Facts')).toBeNull();
    expect(screen.queryByLabelText('Use this nutrition label')).toBeNull();

    const create = jest.spyOn(api.bevs, 'create');
    await fireEvent.press(screen.getByText('Not sure, estimate it'));
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Looks new');
    await fireEvent.press(screen.getByRole('button', { name: 'Add and rank it' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
    expect(create.mock.calls.at(-1)![0]).toMatchObject({ name: 'Qzx Scanned Seltzer', categoryId: 'sparkling_water' });
    expect(create.mock.calls.at(-1)![0]).not.toHaveProperty('nutrition');
  });

  it('says so when the barcode is unknown, and fills in nothing', async () => {
    jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValue(null);
    await toDetails();
    await scan();
    expect(await screen.findByText("Bevi doesn't know that barcode. Try another, or close this and enter the details yourself.")).toBeTruthy();
    expect(field('Name')).toBe('');
    expect(screen.getByText(HINT)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose a category' })).toBeTruthy();
  });
});

// After the barcode-scan tests: AccessibilityInfo.announceForAccessibility is a jest.fn the preset
// never resets, and they count what it was told.
it('keeps a label read through a barcode scan with no nutrition and through Back, and files it under the name as last typed', async () => {
  jest.mocked(recogniseText).mockResolvedValue(VISION_FIXTURES['bai-kula-watermelon']!);
  const create = jest.spyOn(api.bevs, 'create');
  await renderWizard();
  await addPhoto();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fillDetails({ name: 'Qzx First Name', category: 'Soda' });
  await fireEvent.press(screen.getByLabelText('Add label photo'));
  await fireEvent.press(await screen.findByLabelText('Read nutrition from the label photo'));
  await fireEvent.press(await screen.findByLabelText('Use this nutrition label', {}, { timeout: 8000 }));
  expect(screen.getByText('Nutrition added to this Bev.')).toBeTruthy();

  // The barcode knows the product but lists no nutrition: it fills the brand and leaves the read alone.
  jest.spyOn(api.nutrition!, 'lookupProduct').mockResolvedValueOnce({ barcode: '012345678901', name: 'Qzx Scanned Seltzer', brand: 'Nowhere Co', categoryId: 'soda', nutrition: null });
  await fireEvent.press(screen.getByLabelText('Scan barcode to fill in details'));
  await fireEvent.changeText(screen.getByLabelText('Or enter barcode digits'), '012345678901');
  await fireEvent.press(screen.getByLabelText('Look up entered barcode'));
  await waitFor(() => expect(screen.getByLabelText('Brand or shop (optional)').props.value).toBe('Nowhere Co'));
  expect(screen.getByText('Nutrition added to this Bev.')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Name'), 'Qzx Renamed Soda');
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('Looks new');
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(screen.getByText('Nutrition added to this Bev.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('Looks new');
  await fireEvent.press(await screen.findByRole('button', { name: 'Add and rank it' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
  expect(create.mock.calls.at(-1)![0].nutrition).toMatchObject({ source: 'label-ocr', productName: 'Qzx Renamed Soda' });
});


it('offers a saved creation after relaunch, restores fields and fresh-upload photos, and clears it on success', async () => {
  const session = (await api.getSession())!;
  await saveCreationDraft(session.userId, { form: { name: 'Qzx Restored Tonic', brand: 'Restored brand', flavor: '', categoryId: 'soda', priceTier: null, priceEstimated: true }, step: 1, nutrition: null, scanned: null }, { uri: 'blob:gone', file: JPEG_BYTES, mimeType: 'image/jpeg', width: 600, height: 800 }, null, draftEpoch());
  const create = jest.spyOn(api.bevs, 'create');
  await renderWizard();
  await fireEvent.press(await screen.findByLabelText('Resume draft'));
  expect(screen.getByLabelText('Name').props.value).toBe('Qzx Restored Tonic');
  expect(create).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Next'));
  await screen.findByText('Looks new');
  await fireEvent.press(screen.getByLabelText('Add and rank it'));
  await waitFor(() => expect(mockReplace).toHaveBeenCalled(), READY_TIMEOUT);
  expect(await loadCreationDraft(session.userId)).toBeNull();
});
