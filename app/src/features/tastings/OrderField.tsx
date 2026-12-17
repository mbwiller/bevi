import { ORDER_TEXT_LIMITS, type DrinkOrder } from '@bevi/shared';
import { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Pill } from '@/components/Pill';
import { Sheet, SheetScrollView } from '@/components/Sheet';
import { TextField } from '@/components/TextField';
import { spacing, type, useTheme } from '@/theme';

import { ICE_LABELS, MILKS, SIZES, SWEETNESS, orderLine, readOrder } from './order';

interface OrderFieldProps {
  value?: DrinkOrder;
  onChange: (order: DrinkOrder) => void;
  disabled?: boolean;
  /** A restored draft may outlive the capability. Keep it visible and removable. */
  enabled: boolean;
}

export function OrderField({ value, onChange, disabled, enabled }: OrderFieldProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const line = orderLine(value);
  if (!enabled && !line) return null;
  return (
    <View style={styles.field}>
      {line ? <Text style={[type.body, { color: colors.text }]}>{line}</Text> : null}
      {enabled ? (
        <Button
          block
          variant="outlined"
          disabled={disabled}
          onPress={() => {
            Keyboard.dismiss();
            setOpen(true);
          }}
        >
          {line ? 'Edit drink options' : 'Customize drink'}
        </Button>
      ) : (
        <>
          <Text accessibilityRole="alert" style={[type.body, { color: colors.scoreLow }]}>
            Drink options are unavailable. Keep your draft or remove the options to post.
          </Text>
          <Button variant="outlined" disabled={disabled} onPress={() => onChange({})}>
            Remove drink options
          </Button>
        </>
      )}
      <OrderSheet
        open={enabled && open}
        value={value}
        onApply={(order) => {
          onChange(order);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

interface OrderSheetProps {
  open: boolean;
  value?: DrinkOrder;
  onApply: (order: DrinkOrder) => void;
  onClose: () => void;
  privateOnly?: boolean;
  pending?: boolean;
  error?: string;
}

export function OrderSheet({ open, value, onApply, onClose, privateOnly = false, pending = false, error }: OrderSheetProps) {
  const { colors } = useTheme();
  const [fields, setFields] = useState<DrinkOrder>({});
  const [sweet, setSweet] = useState('');
  const [otherMilk, setOtherMilk] = useState(false);
  const [otherSize, setOtherSize] = useState(false);
  const [exact, setExact] = useState(false);
  useEffect(() => {
    if (!open) return;
    setFields(value ?? {});
    setSweet(String(value?.sweetness ?? ''));
    setOtherMilk(!!value?.milk && !MILKS.includes(value.milk));
    setOtherSize(!!value?.size && !SIZES.includes(value.size));
    setExact(value?.sweetness !== undefined && !SWEETNESS.includes(value.sweetness));
  }, [open, value]);
  const incomplete = (otherSize && !fields.size?.trim()) || (otherMilk && !fields.milk?.trim()) || (exact && !sweet.trim());
  const order = incomplete ? null : readOrder(fields, sweet);
  const badSweet = readOrder({}, sweet) === null;
  const line = orderLine(order ?? undefined);
  function clear() {
    setFields({});
    setSweet('');
    setOtherMilk(false);
    setOtherSize(false);
    setExact(false);
  }
  function dismiss() {
    if (pending) return;
    Keyboard.dismiss();
    onClose();
  }
  function options(
    label: string,
    items: readonly string[],
    selected: string | undefined,
    pick: (item: string | undefined) => void,
  ) {
    return (
      <View>
        <Text style={[type.heading, { color: colors.text }]}>{label}</Text>
        <View style={styles.choices}>
          {items.map((item) => (
            <Pill
              key={item}
              active={selected === item}
              accessibilityLabel={label + ', ' + item}
              onPress={() => pick(selected === item ? undefined : item)}
            >
              {item}
            </Pill>
          ))}
        </View>
      </View>
    );
  }
  return (
    <Sheet
      title={privateOnly ? 'Edit usual' : 'Customize drink'}
      open={open}
      snap={90}
      expand
      scroll={false}
      onClose={dismiss}
      footer={
        <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.surface }]}>
          {error ? (
            <Text accessibilityRole="alert" style={[type.caption, { color: colors.scoreLow }]}>
              {error}
            </Text>
          ) : null}
          {!order ? (
            <Text accessibilityRole="alert" style={[type.caption, { color: colors.scoreLow }]}>
              {incomplete
                ? 'Fill in your custom choice or tap Other again to clear it.'
                : badSweet
                  ? 'Enter a whole number from 0 to 100.'
                  : 'Check the length and use one line per option.'}
            </Text>
          ) : (
            <Text numberOfLines={2} style={[type.caption, { color: colors.textSecondary }]}>
              {line || 'As served'}
            </Text>
          )}
          <View style={styles.buttons}>
            <Button variant="ghost" disabled={pending} onPress={dismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              style={styles.apply}
              loading={pending}
              disabled={!order || pending}
              onPress={() => {
                if (order) {
                  Keyboard.dismiss();
                  onApply(order);
                }
              }}
            >
              {privateOnly ? 'Update usual' : 'Apply options'}
            </Button>
          </View>
        </View>
      }
    >
      <SheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
        pointerEvents={pending ? 'none' : 'auto'}
      >
        <Text style={[type.body, { color: colors.textSecondary }]}>
          {privateOnly
            ? 'Only you can see this saved order. Earlier posts stay the same.'
            : 'Optional. Your order will appear on this post. Tap a choice again to clear it.'}
        </Text>
        {options(
          'Sweetness',
          [...SWEETNESS.map((n) => n + '%'), 'Other'],
          exact ? 'Other' : sweet ? sweet + '%' : undefined,
          (item) => {
            setExact(item === 'Other');
            setSweet(item && item !== 'Other' ? item.slice(0, -1) : '');
          },
        )}
        {exact ? (
          <TextField label="Sweetness percent" value={sweet} type="numeric" placeholder="0 to 100" onChange={setSweet} />
        ) : null}
        {options('Milk', [...MILKS, 'Other'], otherMilk ? 'Other' : fields.milk, (item) => {
          setOtherMilk(item === 'Other');
          setFields({ ...fields, milk: item === 'Other' ? undefined : item });
        })}
        {otherMilk ? (
          <TextField
            label="Other milk"
            value={fields.milk ?? ''}
            maxLength={ORDER_TEXT_LIMITS.milk}
            placeholder="Lactose-free milk"
            onChange={(milk) => setFields({ ...fields, milk })}
          />
        ) : null}
        {options('Ice', Object.values(ICE_LABELS), fields.ice ? ICE_LABELS[fields.ice] : undefined, (item) => {
          const ice = (Object.keys(ICE_LABELS) as (keyof typeof ICE_LABELS)[]).find((key) => ICE_LABELS[key] === item);
          setFields({ ...fields, ice });
        })}
        {options('Size', [...SIZES, 'Other'], otherSize ? 'Other' : fields.size, (item) => {
          setOtherSize(item === 'Other');
          setFields({ ...fields, size: item === 'Other' ? undefined : item });
        })}
        {otherSize ? (
          <TextField
            label="Other size"
            placeholder="16 oz"
            value={fields.size ?? ''}
            maxLength={ORDER_TEXT_LIMITS.size}
            onChange={(size) => setFields({ ...fields, size })}
          />
        ) : null}
        <TextField
          label="Toppings"
          value={fields.toppings ?? ''}
          maxLength={ORDER_TEXT_LIMITS.toppings}
          placeholder="Boba, cold foam"
          onChange={(toppings) => setFields({ ...fields, toppings })}
        />
        <TextField
          label="Other changes"
          value={fields.extras ?? ''}
          maxLength={ORDER_TEXT_LIMITS.extras}
          placeholder="Extra shot, half caf"
          onChange={(extras) => setFields({ ...fields, extras })}
        />
        <Button variant="ghost" onPress={clear}>
          Clear all options
        </Button>
      </SheetScrollView>
    </Sheet>
  );
}
const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  body: { padding: spacing.gutter, gap: spacing.md },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.sm,
    rowGap: spacing.lg,
    paddingVertical: spacing.sm,
  },
  footer: {
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  apply: { flex: 1 },
});
