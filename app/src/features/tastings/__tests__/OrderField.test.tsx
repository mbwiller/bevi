import type { DrinkOrder } from '@bevi/shared';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { OrderField, OrderSheet } from '../OrderField';
import { orderLine, readOrder } from '../order';

const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const typeIn = async (label: string, text: string) => fireEvent.changeText(await screen.findByLabelText(label), text);

it('keeps all six dimensions, including zero sweetness and no ice, and trims optional text', async () => {
  const onChange = jest.fn();
  await render(<OrderField enabled onChange={onChange} />);
  await press('Customize drink');
  await press('Sweetness, 0%');
  await press('Milk, Oat milk');
  await press('Ice, No ice');
  await press('Size, Medium');
  await typeIn('Toppings', ' Boba ');
  await typeIn('Other changes', ' Extra espresso ');
  const expected: DrinkOrder = {
    sweetness: 0,
    milk: 'Oat milk',
    ice: 'none',
    size: 'Medium',
    toppings: 'Boba',
    extras: 'Extra espresso',
  };
  expect(screen.getByText('Medium · Oat milk · 0% sweet · No ice · Boba · Extra espresso')).toBeTruthy();
  await press('Apply options');
  expect(onChange).toHaveBeenCalledWith(expected);
});

it('requires finished custom fields and exact percentages within range', async () => {
  const onApply = jest.fn();
  await render(<OrderSheet open onClose={jest.fn()} onApply={onApply} />);
  await press('Sweetness, Other');
  expect(screen.getByLabelText('Apply options')).toBeDisabled();
  for (const t of ['101', '-5', '22.5', '0x1', '1000', '3%']) {
    await typeIn('Sweetness percent', t);
    expect(screen.getByLabelText('Apply options')).toBeDisabled();
  }
  await typeIn('Sweetness percent', '37');
  await press('Milk, Other');
  await typeIn('Other milk', 'Cashew milk');
  await press('Size, Other');
  expect(screen.getByLabelText('Apply options')).toBeDisabled();
  await typeIn('Other size', '16 oz');
  await press('Apply options');
  expect(onApply).toHaveBeenCalledWith({ sweetness: 37, milk: 'Cashew milk', size: '16 oz' });
});

it('cancel leaves the original intact and clear resets custom fields to as served', async () => {
  const value = { sweetness: 87, milk: 'Hemp', size: '12 oz' };
  const onChange = jest.fn();
  await render(<OrderField enabled value={value} onChange={onChange} />);
  await press('Edit drink options');
  expect(screen.getByLabelText('Sweetness percent').props.value).toBe('87');
  await press('Milk, Whole milk');
  await press('Cancel');
  expect(onChange).not.toHaveBeenCalled();
  await press('Edit drink options');
  expect((await screen.findByLabelText('Other milk')).props.value).toBe('Hemp');
  await press('Clear all options');
  expect(screen.getByText('As served')).toBeTruthy();
  await press('Apply options');
  expect(onChange).toHaveBeenCalledWith({});
});

it('rejects invalid or oversized text and never renders malformed choices', () => {
  expect(readOrder({ extras: 'a\nb' }, '')).toBeNull();
  expect(readOrder({ size: '1'.repeat(25) }, '')).toBeNull();
  expect(readOrder({ toppings: '   ' }, '100')).toEqual({ sweetness: 100 });
  expect(orderLine({ sweetness: 101 })).toBe('');
  expect(orderLine(undefined)).toBe('');
});
