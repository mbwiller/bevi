import { parseNutritionPanel, type RecognisedLine } from '../nutritionPanel';
import { VISION_FIXTURES } from '../__fixtures__/visionFixtures';

const line = (text: string, over: Partial<RecognisedLine> = {}): RecognisedLine =>
  ({ text, confidence: 1, x: 0.02, y: 0.5, ...over });

// ---------------------------------------------------------------------------
// Real photographs, taken through this app. Four of the eight were checked
// value by value against the physical package; those are marked, and they are
// the ones that prove the parser is right rather than merely consistent. The
// other four are regression locks on real OCR output.
// ---------------------------------------------------------------------------

describe('panels photographed through the app', () => {
  it('reads a slim energy can — verified against the package', () => {
    // Bloom Crisp Apple: Calories 10, Total Fat 0g, Sodium 0mg,
    // Total Carbohydrate 1g, Total Sugars 0g, Protein 0g.
    expect(parseNutritionPanel(VISION_FIXTURES['bloom-sparkling-energy']!)).toEqual({
      basis: 'Per serving (1 Can (12 fl oz))',
      calories: 10, fatGrams: 0, carbohydrateGrams: 1, sugarGrams: 0, proteinGrams: 0, sodiumMg: 0,
    });
  });

  it('reads a wrapped bottle, sodium and all — verified against the package', () => {
    // Bai Kula Watermelon really does print Sodium 140mg; it has sea salt.
    // Its "Protein 0g" is the line Vision returned as "Protein Og".
    expect(parseNutritionPanel(VISION_FIXTURES['bai-kula-watermelon']!)).toEqual({
      basis: 'Per serving (1 Bottle)',
      calories: 10, fatGrams: 0, carbohydrateGrams: 1, sugarGrams: 1, proteinGrams: 0, sodiumMg: 140,
    });
  });

  it('reads a dim, curved kombucha bottle — verified against the package', () => {
    // Synergy Guava Goddess. "Includes 3g Added Sugars" sits right under
    // "Total Sugars 16g"; taking it would report 3 and look plausible.
    expect(parseNutritionPanel(VISION_FIXTURES['synergy-guava-goddess']!)).toEqual({
      basis: 'Per serving (1 bottle)',
      calories: 60, fatGrams: 0, carbohydrateGrams: 16, sugarGrams: 16, proteinGrams: 0, sodiumMg: 10,
    });
  });

  it('leaves an abbreviated "Total Carb. <1g" unread — verified against the package', () => {
    // Jarritos Zero prints a bound, not a value. "Not listed" is the correct
    // reading of it; 0 or 1 would both be inventions.
    const panel = parseNutritionPanel(VISION_FIXTURES['jarritos-zero-mandarin']!);
    expect(panel).toEqual({
      basis: 'Per serving (1 can (355mL))',
      calories: 0, fatGrams: 0, carbohydrateGrams: null, sugarGrams: 0, proteinGrams: 0, sodiumMg: 25,
    });
  });

  it('reads a panel whose every word Vision mangled', () => {
    // Joe Tea came back with "Selving size", "Nutrit.on Facts" and "Amahunt
    // per serving" — all at confidence 1.00 — while every number was perfect.
    // An exact phrase match threw the whole panel away.
    const panel = parseNutritionPanel(VISION_FIXTURES['joe-s-unsweetened-black-tea']!);
    expect(panel?.basis).toBe('Per serving (1 bottle)');
    expect(panel).toMatchObject({ calories: 0, fatGrams: 0, carbohydrateGrams: 0, sugarGrams: 0, proteinGrams: 0, sodiumMg: 0 });
  });

  it('refuses the gram nutrients on a can that misread their units', () => {
    // Celsius came back as "Total Carbohydrate 0mg" / "Protein 0mg", which is
    // Vision misreading "0g". Dividing by 1000 would turn a misread "46g"
    // into a believable 0.05g, so these stay unread. Sodium IS milligrams and
    // survives. Its "Total Sugars" really is absent from the package.
    expect(parseNutritionPanel(VISION_FIXTURES['celsius-green-apple-cherry']!)).toEqual({
      basis: 'Per serving (12 fl.oz (355mL))',
      calories: 10, fatGrams: null, carbohydrateGrams: null, sugarGrams: null, proteinGrams: null, sodiumMg: 5,
    });
  });

  it('reads every remaining fixture without inventing a number', () => {
    // Named in the assertion rather than passed as a message: jest's `expect`
    // takes one argument.
    const unread = Object.entries(VISION_FIXTURES)
      .filter(([, lines]) => parseNutritionPanel(lines) === null)
      .map(([name]) => name);
    expect(unread).toEqual([]);

    const nonFinite = Object.entries(VISION_FIXTURES).flatMap(([name, lines]) =>
      Object.entries(parseNutritionPanel(lines)!)
        .filter(([key, value]) => key !== 'basis' && value !== null && !Number.isFinite(value as number))
        .map(([key]) => `${name}.${key}`));
    expect(nonFinite).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// The rules that keep a wrong number off the screen.
// ---------------------------------------------------------------------------

describe('what it refuses', () => {
  it('takes the per-serving column on a dual-column panel, not per-container', () => {
    const panel = parseNutritionPanel([
      line('Serving size 8 fl oz (240 mL)', { y: 0.9 }),
      line('Calories', { y: 0.8, x: 0.02 }),
      line('110', { y: 0.8, x: 0.59 }),
      line('220', { y: 0.8, x: 0.74 }),
    ]);
    expect(panel?.calories).toBe(110);
  });

  it('never lets "Includes Xg Added Sugars" overwrite Total Sugars', () => {
    const panel = parseNutritionPanel([
      line('Serving size 12 fl oz (355 mL)', { y: 0.9 }),
      line('Total Sugars 39g', { y: 0.6 }),
      line('Includes 46g Added Sugars', { y: 0.58, x: 0.08 }),
    ]);
    expect(panel?.sugarGrams).toBe(39);
  });

  it('never lets Saturated or Trans Fat become Total Fat', () => {
    const panel = parseNutritionPanel([
      line('Serving size 355 mL', { y: 0.9 }),
      line('Saturated Fat 1.5g', { y: 0.7, x: 0.05 }),
      line('Trans Fat 0g', { y: 0.68, x: 0.05 }),
      line('Total Fat 8g', { y: 0.72 }),
    ]);
    expect(panel?.fatGrams).toBe(8);
  });

  it('keeps a printed zero and invents nothing for an absent nutrient', () => {
    const panel = parseNutritionPanel([
      line('Serving size 355 mL', { y: 0.9 }),
      line('Total Fat 0g', { y: 0.7 }),
      line('Sodium 45mg', { y: 0.68 }),
    ]);
    expect(panel?.fatGrams).toBe(0);
    expect(panel?.proteinGrams).toBeNull();
    expect(panel?.carbohydrateGrams).toBeNull();
    expect(panel?.calories).toBeNull();
  });

  it('treats "<1g" as the bound it is, not as a number', () => {
    const panel = parseNutritionPanel([
      line('Serving size 355 mL', { y: 0.9 }),
      line('Total Fat 12g', { y: 0.7 }),
      line('Protein <1g', { y: 0.68 }),
    ]);
    expect(panel?.proteinGrams).toBeNull();
  });

  it('refuses a whole reading when the basis cannot be pinned down', () => {
    // Amounts with no basis are numbers attached to an unknown quantity.
    const panel = parseNutritionPanel([
      line('Total Fat 2.5g', { y: 0.7 }),
      line('Sodium 125mg', { y: 0.68 }),
    ]);
    expect(panel).toBeNull();
  });

  it('ignores a region Vision says it could not read', () => {
    const panel = parseNutritionPanel([
      line('Serving size 355 mL', { y: 0.9 }),
      line('Total Fat 99g', { y: 0.7, confidence: 0.2 }),
    ]);
    expect(panel).toBeNull();
  });

  it('is not fooled by a photo of the front of the can', () => {
    expect(parseNutritionPanel([
      line('MOUNTAIN DEW', { y: 0.6 }),
      line('12 FL OZ (355 mL)', { y: 0.4 }),
    ])).toBeNull();
  });

  it('converts sodium printed in grams, and reads the abbreviated carb row', () => {
    const panel = parseNutritionPanel([
      line('Serving Size 1 can (355mL)', { y: 0.9 }),
      line('Sodium 1.2g', { y: 0.7 }),
      line('Total Carb. 24g', { y: 0.68 }),
    ]);
    expect(panel?.sodiumMg).toBe(1200);
    expect(panel?.carbohydrateGrams).toBe(24);
  });
});

// ---------------------------------------------------------------------------
// Review of PR #338: lines that used to produce a believable, wrong number.
// Made up, but each is a misreading Vision makes or a row real panels print.
// ---------------------------------------------------------------------------

const SERVING = line('Serving size 1 can (355mL)', { y: 0.9 });

describe('an amount is only taken with the unit the nutrient is printed in', () => {
  it('leaves a gram nutrient out when its unit is missing or misread as a 9', () => {
    // "46g" read as "469", "0g" read as "09": no way to tell the 9 from a digit.
    const panel = parseNutritionPanel([
      SERVING,
      line('Total Sugars 469', { y: 0.6 }),
      line('Protein 09', { y: 0.55 }),
      line('Sodium 140mg', { y: 0.5 }),
    ]);
    expect(panel).toMatchObject({ sugarGrams: null, proteinGrams: null, sodiumMg: 140 });
  });

  it('never takes a %DV as an amount', () => {
    const panel = parseNutritionPanel([
      SERVING,
      line('Total Fat 15%', { y: 0.6 }),
      line('Calories 5%', { y: 0.7 }),
      line('Sodium 140mg', { y: 0.5 }),
    ]);
    expect(panel).toMatchObject({ fatGrams: null, calories: null, sodiumMg: 140 });
  });

  it('still reads "0g" misread as "Og" or "og"', () => {
    const panel = parseNutritionPanel([
      SERVING,
      line('Protein Og', { y: 0.6 }),
      line('Total Fat og', { y: 0.55 }),
    ]);
    expect(panel).toMatchObject({ proteinGrams: 0, fatGrams: 0 });
  });

  it('refuses sodium printed in micrograms, which would divide a misread "mg" by 1000', () => {
    const panel = parseNutritionPanel([
      SERVING,
      line('Sodium 140mcg', { y: 0.6 }),
      line('Total Fat 0g', { y: 0.55 }),
    ]);
    expect(panel?.sodiumMg).toBeNull();
  });

  it('does not take a "Calories per gram: Fat 9" footnote as fat', () => {
    const panel = parseNutritionPanel([
      SERVING,
      line('Calories per gram:', { y: 0.3 }),
      line('Fat 9', { y: 0.28 }),
      line('Sodium 10mg', { y: 0.5 }),
    ]);
    expect(panel?.fatGrams).toBeNull();
  });

  it('refuses a calorie count printed with a mass unit', () => {
    const panel = parseNutritionPanel([
      SERVING,
      line('Calories 10mg', { y: 0.7 }),
      line('Sodium 10mg', { y: 0.5 }),
    ]);
    expect(panel?.calories).toBeNull();
  });
});

describe('commas and points in an amount', () => {
  it('reads "1,140mg" as a thousands separator', () => {
    const panel = parseNutritionPanel([SERVING, line('Sodium 1,140mg', { y: 0.6 })]);
    expect(panel?.sodiumMg).toBe(1140);
  });

  it('refuses a decimal comma: on a US panel "0,5" is a misread, and which one is unknowable', () => {
    const panel = parseNutritionPanel([
      SERVING,
      line('Total Fat 0,5g', { y: 0.6 }),
      line('Sodium 1,14mg', { y: 0.55 }),
      line('Protein 1g', { y: 0.5 }),
    ]);
    expect(panel).toMatchObject({ fatGrams: null, sodiumMg: null, proteinGrams: 1 });
  });

  it('refuses a point with three digits after it, which is a misread thousands comma', () => {
    // "1,140mg" read as "1.140mg" would otherwise be a believable 1.14 mg.
    const panel = parseNutritionPanel([
      SERVING,
      line('Sodium 1.140mg', { y: 0.6 }),
      line('Saturated Fat 1.5g', { y: 0.55 }),
      line('Total Fat 1.5g', { y: 0.56 }),
    ]);
    expect(panel).toMatchObject({ sodiumMg: null, fatGrams: 1.5 });
  });
});

describe('which line is the calories row', () => {
  it('skips "Calories from Fat" and takes the real row after it', () => {
    const panel = parseNutritionPanel([
      SERVING,
      line('Calories from Fat 45', { y: 0.75 }),
      line('Calories 110', { y: 0.7 }),
    ]);
    expect(panel?.calories).toBe(110);
  });

  it('never takes the daily-value footnote', () => {
    const panel = parseNutritionPanel([
      SERVING,
      line('Calories: 2,000 2,500', { y: 0.2 }),
      line('2,000 calories a day is used for general nutrition advice.', { y: 0.18 }),
      line('Sodium 10mg', { y: 0.5 }),
    ]);
    expect(panel?.calories).toBeNull();
  });

  it('does not read "10 CALORIES" off the front of the can, nor a number beside it', () => {
    const panel = parseNutritionPanel([
      SERVING,
      line('10 CALORIES', { y: 0.7, x: 0.02 }),
      line('200', { y: 0.7, x: 0.5 }),
      line('Sodium 10mg', { y: 0.5 }),
    ]);
    expect(panel?.calories).toBeNull();
  });

  it('moves on to the real row when an earlier candidate is skipped', () => {
    const panel = parseNutritionPanel([
      SERVING,
      line('10 CALORIES', { y: 0.95 }),
      line('Calories: 2,000 2,500', { y: 0.2 }),
      line('Calories', { y: 0.7, x: 0.02 }),
      line('60', { y: 0.7, x: 0.55 }),
    ]);
    expect(panel?.calories).toBe(60);
  });

  it('does not take a nutrient from a line that starts with a number', () => {
    // Front-of-can claims: words() drops the digits, so "0 SUGAR" looked like a Sugars row.
    const panel = parseNutritionPanel([
      SERVING,
      line('0 SUGAR 46g CARBS', { y: 0.95 }),
      line('Sodium 10mg', { y: 0.5 }),
    ]);
    expect(panel?.sugarGrams).toBeNull();
  });
});

describe('the per-100 basis', () => {
  it('refuses a per-serving panel whose serving size it missed, despite a "per 100ml" elsewhere', () => {
    expect(parseNutritionPanel([
      line('Nutrition Facts', { y: 0.95 }),
      line('Serv. size 1 can', { y: 0.9 }),
      line('Amount per serving', { y: 0.85 }),
      line('Calories 140', { y: 0.8 }),
      line('Total Sugars 39g', { y: 0.6 }),
      line('Caffeine 32mg per 100ml', { y: 0.2 }),
    ])).toBeNull();
  });

  it('refuses a "per 100ml" that only appears beside another amount', () => {
    // No "Amount per serving" here: the caffeine line alone must not set the basis.
    expect(parseNutritionPanel([
      line('Serv. size 1 can', { y: 0.9 }),
      line('Calories 140', { y: 0.8 }),
      line('Total Sugars 39g', { y: 0.6 }),
      line('Caffeine 32mg per 100ml', { y: 0.2 }),
    ])).toBeNull();
  });

  it('uses it when the panel is headed per 100', () => {
    const panel = parseNutritionPanel([
      line('Nutrition information', { y: 0.95 }),
      line('Per 100ml', { y: 0.9, x: 0.5 }),
      line('Total Sugars 10.6g', { y: 0.6 }),
    ]);
    expect(panel).toMatchObject({ basis: 'Per 100 g / 100 ml (as listed)', sugarGrams: 10.6 });
  });

  it('refuses a per-100 heading on a panel that also says it is per serving', () => {
    expect(parseNutritionPanel([
      line('Amount per serving', { y: 0.9 }),
      line('Per 100ml', { y: 0.9, x: 0.5 }),
      line('Total Sugars 39g', { y: 0.6 }),
    ])).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Rows that name a nutrient but are not its amount per serving.
// ---------------------------------------------------------------------------

const CALORIES = line('Calories 10', { y: 0.8 });

describe('the old daily-value footnote never supplies a value', () => {
  // Pre-2016 panels end with a table of daily values for a 2,000 and a
  // 2,500 calorie diet, laid out like nutrient rows.
  const header = line('Calories: 2,000 2,500', { y: 0.3 });

  it('takes nothing from it when the real row was refused or is missing', () => {
    const panel = parseNutritionPanel([
      SERVING,
      CALORIES,
      line('Total Carb. <1g', { y: 0.6 }),
      header,
      line('Total Fat Less than 65g 80g', { y: 0.28 }),
      line('Sat Fat Less than 20g 25g', { y: 0.26 }),
      line('Sodium Less than 2,400mg 2,400mg', { y: 0.24 }),
      line('Total Carbohydrate 300g 375g', { y: 0.22 }),
      line('Dietary Fiber 25g 30g', { y: 0.2 }),
    ]);
    expect(panel).toEqual({
      basis: 'Per serving (1 can (355mL))',
      calories: 10, fatGrams: null, carbohydrateGrams: null, sugarGrams: null, proteinGrams: null, sodiumMg: null,
    });
  });

  it('knows its rows by their reference amounts, with "Less than" and the header lost', () => {
    const panel = parseNutritionPanel([
      SERVING,
      CALORIES,
      line('Total Fat 65g 80g', { y: 0.28 }),
      line('Sodium 2,400mg 2,400mg', { y: 0.24 }),
      line('Total Carbohydrate 300g 375g', { y: 0.22 }),
    ]);
    expect(panel).toMatchObject({ fatGrams: null, sodiumMg: null, carbohydrateGrams: null });
  });

  it('still knows a row when one of its two columns is misread', () => {
    const panel = parseNutritionPanel([
      SERVING,
      CALORIES,
      line('Total Fat 66g 80g', { y: 0.28 }),
      line('Total Carbohydrate 300g 3759', { y: 0.22 }),
      line('Sodium 2,300mg 2.30Omg', { y: 0.2 }),
    ]);
    expect(panel).toMatchObject({ fatGrams: null, carbohydrateGrams: null, sodiumMg: null });
  });

  it('takes nothing below its header, even a row Vision split from its second column', () => {
    const panel = parseNutritionPanel([
      SERVING,
      CALORIES,
      line('Calories:', { y: 0.3, x: 0.02 }),
      line('2,000', { y: 0.3, x: 0.5 }),
      line('2,500', { y: 0.3, x: 0.7 }),
      line('Total Carbohydrate 310g', { y: 0.22 }),
      line('375g', { y: 0.22, x: 0.7 }),
      line('Total Fat 64g', { y: 0.28 }),
    ]);
    expect(panel).toMatchObject({ carbohydrateGrams: null, fatGrams: null });
  });

  it('still reads the real rows above it, and a dual-column row with other amounts', () => {
    const panel = parseNutritionPanel([
      SERVING,
      CALORIES,
      line('Total Fat 8g 16g', { y: 0.7 }),
      line('Sodium 140mg 280mg', { y: 0.68 }),
      line('Total Carbohydrate 30g 60g', { y: 0.66 }),
      header,
      line('Total Fat Less than 65g 80g', { y: 0.28 }),
      line('Total Carbohydrate 300g 375g', { y: 0.22 }),
    ]);
    expect(panel).toMatchObject({ fatGrams: 8, sodiumMg: 140, carbohydrateGrams: 30 });
  });
});

describe('only the Total Sugars row is sugars', () => {
  it.each(['Sugar Alcohol 5g', 'Sugar Alcohols 5g', 'Erythritol 5g'])('does not read "%s" as sugars', (text) => {
    const panel = parseNutritionPanel([SERVING, CALORIES, line(text, { y: 0.6 })]);
    expect(panel?.sugarGrams).toBeNull();
  });

  it('does not fall back to sugar alcohols when the Total Sugars row was refused', () => {
    const panel = parseNutritionPanel([
      SERVING,
      CALORIES,
      line('Total Sugars <1g', { y: 0.6 }),
      line('Sugar Alcohol 5g', { y: 0.58 }),
    ]);
    expect(panel?.sugarGrams).toBeNull();
  });

  it.each(['Includes 10g Added Sugars', 'Added Sugars 10g'])('does not take "%s" when Total Sugars is missing', (text) => {
    const panel = parseNutritionPanel([SERVING, CALORIES, line(text, { y: 0.6 })]);
    expect(panel?.sugarGrams).toBeNull();
  });
});

describe('sodium printed in grams', () => {
  it('converts a plausible amount', () => {
    const panel = parseNutritionPanel([SERVING, line('Sodium 0.14g', { y: 0.6 })]);
    expect(panel?.sodiumMg).toBe(140);
  });

  it.each(['Sodium 140g', 'Sodium 5g'])('refuses "%s", a misread "mg" no drink could carry', (text) => {
    const panel = parseNutritionPanel([SERVING, CALORIES, line(text, { y: 0.6 })]);
    expect(panel?.sodiumMg).toBeNull();
  });
});
