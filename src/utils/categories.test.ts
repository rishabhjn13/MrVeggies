import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
// The script runs extractCategories() and writes a file as soon as it is
// imported, so `node:fs` is mocked and the module is re-imported per test.
const fsMock = vi.hoisted(() => ({
    readFileSync: vi.fn(),
    writeFileSync: vi.fn(),
    mkdirSync: vi.fn(),
})); 

vi.mock('node:fs', () => ({
    default: fsMock,
    ...fsMock,
}));

// Real (unmocked) fs, only used to load data/products.csv for the real-data tests.
const realFs = await vi.importActual<typeof import('node:fs')>('node:fs');

const CSV_PATH = path.resolve(process.cwd(), 'data/products.csv');
const OUTPUT_PATH = path.resolve(process.cwd(), 'data/categories.json');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a CSV where each row has the given raw category value. */
function csvFromCategories(...categories: string[]): string {
    const lines = ['name,category'];
    categories.forEach((category, i) => {
        lines.push(`Product ${i},"${category}"`);
    });
    return lines.join('\n');
}

/** Build a CSV with `n` rows for each category, e.g. { Dairy: 3, Snacks: 2 }. */
function csvFromCounts(counts: Record<string, number>): string {
    const categories: string[] = [];
    for (const [category, n] of Object.entries(counts)) {
        for (let i = 0; i < n; i++) categories.push(category);
    }
    return csvFromCategories(...categories);
}

/** Import a fresh copy of the script with `csv` as the contents of products.csv. */
async function loadScript(csv: string) {
    vi.resetModules();
    fsMock.readFileSync.mockReturnValue(csv);
    return import('../../scripts/extract-categories');
}

/** Run the script against `csv` and return the generated categories. */
async function run(csv: string) {
    const mod = await loadScript(csv);
    return mod.extractCategories();
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('extract-categories', () => {
    let logSpy: ReturnType<typeof vi.spyOn>;
    let warnSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        vi.clearAllMocks();
        logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
        warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('counting and sorting', () => {
        it('counts products per top-level category and sorts by count descending', async () => {
            const result = await run(
                csvFromCategories('Bakery', 'Dairy', 'Snacks', 'Dairy', 'Snacks', 'Dairy'),
            );

            expect(result).toEqual([
                { id: 'dairy', name: 'Dairy', count: '3' },
                { id: 'snacks', name: 'Snacks', count: '2' },
                { id: 'bakery', name: 'Bakery', count: '1' },
            ]);
        });

        it('only uses the top-level segment of pipe-separated categories', async () => {
            const result = await run(
                csvFromCategories('Dairy|Milk', 'Dairy|Cheese|Cheddar', 'Snacks|Chips'),
            );

            expect(result).toEqual([
                { id: 'dairy', name: 'Dairy', count: '2' },
                { id: 'snacks', name: 'Snacks', count: '1' },
            ]);
        });

        it('trims whitespace around the category and top-level segment', async () => {
            const result = await run(
                csvFromCategories('  Snacks  | Chips', 'Snacks', ' Snacks '),
            );

            expect(result).toEqual([{ id: 'snacks', name: 'Snacks', count: '3' }]);
        });

        it('keeps first-seen order for categories with equal counts', async () => {
            const result = await run(csvFromCategories('Zebra', 'Apple', 'Mango'));

            expect(result.map((c) => c.name)).toEqual(['Zebra', 'Apple', 'Mango']);
        });

        it('treats categories case-sensitively (raw keys differ)', async () => {
            const result = await run(csvFromCategories('Snacks', 'snacks'));

            expect(result).toHaveLength(2);
        });
    });

    describe('skipping bad rows', () => {
        it('skips rows with an empty or whitespace-only category', async () => {
            const csv = ['name,category', 'A,Dairy', 'B,', 'C,   ', 'D,Dairy'].join('\n');

            const result = await run(csv);

            expect(result).toEqual([{ id: 'dairy', name: 'Dairy', count: '2' }]);
        });

        it('skips rows whose top-level segment is empty (e.g. "|Sub")', async () => {
            const result = await run(csvFromCategories('|Orphan', 'Dairy'));

            expect(result).toEqual([{ id: 'dairy', name: 'Dairy', count: '1' }]);
        });

        it('skips completely empty lines', async () => {
            const csv = 'name,category\nA,Dairy\n\n\nB,Dairy\n';

            const result = await run(csv);

            expect(result).toEqual([{ id: 'dairy', name: 'Dairy', count: '2' }]);
        });

        it('returns an empty array when the CSV has no category column', async () => {
            const result = await run('name,price\nApple,10\nMilk,20');

            expect(result).toEqual([]);
        });

        it('returns an empty array for a header-only CSV', async () => {
            const result = await run('name,category');

            expect(result).toEqual([]);
        });
    });

    describe('slug (id) generation', () => {
        it.each([
            ['Dairy', 'dairy'],
            ['Fruits & Vegetables', 'fruits-and-vegetables'],
            ['Fruits&Vegetables', 'fruits-and-vegetables'],
            ['DairyAndEggs', 'dairy-and-eggs'],
            ['Snacks, Chips!', 'snacks-chips'],
            ['  Home   Care  ', 'home-care'],
            ['Tea/Coffee', 'tea-coffee'],
            // formats found in the real products.csv
            ['Computers&Accessories', 'computers-and-accessories'],
            ['Home&Kitchen', 'home-and-kitchen'],
            ['OfficeProducts', 'office-products'],
            ['MusicalInstruments', 'musical-instruments'],
            ['Health&PersonalCare', 'health-and-personal-care'],
            ['Car&Motorbike', 'car-and-motorbike'],
        ])('converts %j to id %j', async (raw, expectedId) => {
            const [category] = await run(csvFromCategories(raw));

            expect(category.id).toBe(expectedId);
        });

        it('strips leading and trailing dashes from the slug', async () => {
            const [category] = await run(csvFromCategories('--Snacks--'));

            expect(category.id).toBe('snacks');
        });

        // Known limitation: different raw names can collapse into the same id.
        it.todo('produces unique ids when two raw categories slugify identically');
    });

    describe('display name formatting', () => {
        it.each([
            ['Dairy', 'Dairy'],
            ['FruitsAndVegetables', 'Fruits And Vegetables'],
            ['Fruits&Vegetables', 'Fruits & Vegetables'],
            ['Snacks & Beverages', 'Snacks & Beverages'],
            ['Home    Care', 'Home Care'],
            // formats found in the real products.csv
            ['Computers&Accessories', 'Computers & Accessories'],
            ['Home&Kitchen', 'Home & Kitchen'],
            ['OfficeProducts', 'Office Products'],
            ['MusicalInstruments', 'Musical Instruments'],
            ['Health&PersonalCare', 'Health & Personal Care'],
            ['Car&Motorbike', 'Car & Motorbike'],
        ])('converts %j to name %j', async (raw, expectedName) => {
            const [category] = await run(csvFromCategories(raw));

            expect(category.name).toBe(expectedName);
        });
    });

    describe('count badge', () => {
        it.each([
            [1, '1'],
            [9, '9'],
            [99, '99'],
            [100, '100+'],
            [109, '100+'],
            [110, '110+'],
            [157, '150+'],
            [999, '990+'],
            [1234, '1230+'],
        ])('formats a count of %i as %j', async (total, expectedBadge) => {
            const [category] = await run(csvFromCounts({ Dairy: total }));

            expect(category.count).toBe(expectedBadge);
        });

        it('always returns the count as a string', async () => {
            const [category] = await run(csvFromCategories('Dairy'));

            expect(typeof category.count).toBe('string');
        });
    });

    describe('CSV parse warnings', () => {
        it('warns when the CSV has parse errors but still returns results', async () => {
            // Row with more fields than the header triggers a TooManyFields error.
            const csv = 'category\nDairy\nSnacks,extra,fields';

            const result = await run(csv);

            expect(warnSpy).toHaveBeenCalledWith('CSV parse warnings:', expect.any(Array));
            expect(result.map((c) => c.name)).toContain('Dairy');
        });

        it('logs at most 5 parse warnings', async () => {
            const badRows = Array.from({ length: 10 }, (_, i) => `Cat${i},extra`);
            const csv = ['category', ...badRows].join('\n');

            await run(csv);

            const [, warnings] = warnSpy.mock.calls[0];
            expect(warnings.length).toBeLessThanOrEqual(5);
        });

        it('does not warn for a well-formed CSV', async () => {
            await run(csvFromCategories('Dairy', 'Snacks'));

            expect(warnSpy).not.toHaveBeenCalled();
        });
    });

    describe('file I/O (module side effects on import)', () => {
        it('reads data/products.csv as utf8', async () => {
            await loadScript(csvFromCategories('Dairy'));

            expect(fsMock.readFileSync).toHaveBeenCalledWith(CSV_PATH, 'utf8');
        });

        it('creates the output directory recursively', async () => {
            await loadScript(csvFromCategories('Dairy'));

            expect(fsMock.mkdirSync).toHaveBeenCalledWith(path.dirname(OUTPUT_PATH), {
                recursive: true,
            });
        });

        it('creates the directory before writing the file', async () => {
            await loadScript(csvFromCategories('Dairy'));

            const mkdirOrder = fsMock.mkdirSync.mock.invocationCallOrder[0];
            const writeOrder = fsMock.writeFileSync.mock.invocationCallOrder[0];
            expect(mkdirOrder).toBeLessThan(writeOrder);
        });

        it('writes pretty-printed JSON with a trailing newline to data/categories.json', async () => {
            const mod = await loadScript(csvFromCategories('Dairy', 'Dairy', 'Snacks'));
            const expected = mod.extractCategories();

            expect(fsMock.writeFileSync).toHaveBeenCalledTimes(1);
            const [filePath, content, encoding] = fsMock.writeFileSync.mock.calls[0];

            expect(filePath).toBe(OUTPUT_PATH);
            expect(encoding).toBe('utf8');
            expect(content).toBe(`${JSON.stringify(expected, null, 2)}\n`);
            expect(JSON.parse(content)).toEqual(expected);
        });

        it('writes an empty JSON array when there are no categories', async () => {
            await loadScript('name,category');

            const [, content] = fsMock.writeFileSync.mock.calls[0];
            expect(content).toBe('[]\n');
        });

        it('logs how many categories were written and where', async () => {
            await loadScript(csvFromCategories('Dairy', 'Snacks', 'Bakery'));

            expect(logSpy).toHaveBeenCalledWith(`Wrote 3 categories to ${OUTPUT_PATH}`);
        });

        it('propagates errors when products.csv cannot be read', async () => {
            vi.resetModules();
            fsMock.readFileSync.mockImplementation(() => {
                throw new Error('ENOENT: no such file or directory');
            });

            await expect(import('../../scripts/extract-categories')).rejects.toThrow('ENOENT');
            expect(fsMock.writeFileSync).not.toHaveBeenCalled();
        });
    });

    // -----------------------------------------------------------------------
    // Runs the script logic against the real data/products.csv.
    // The expected list is a snapshot of the current data: if the CSV changes,
    // update it (the invariant tests below should keep passing regardless).
    // -----------------------------------------------------------------------
    describe.skipIf(!realFs.existsSync(CSV_PATH))('real data/products.csv', () => {
        async function runReal() {
            return run(realFs.readFileSync(CSV_PATH, 'utf8'));
        }

        it('matches the expected category snapshot', async () => {
            expect(await runReal()).toEqual([
                { id: 'electronics', name: 'Electronics', count: '520+' },
                { id: 'computers-and-accessories', name: 'Computers & Accessories', count: '450+' },
                { id: 'home-and-kitchen', name: 'Home & Kitchen', count: '440+' },
                { id: 'office-products', name: 'Office Products', count: '31' },
                { id: 'musical-instruments', name: 'Musical Instruments', count: '2' },
                { id: 'home-improvement', name: 'Home Improvement', count: '2' },
                { id: 'toys-and-games', name: 'Toys & Games', count: '1' },
                { id: 'car-and-motorbike', name: 'Car & Motorbike', count: '1' },
                { id: 'health-and-personal-care', name: 'Health & Personal Care', count: '1' },
            ]);
        });

        it('produces unique, URL-safe ids', async () => {
            const result = await runReal();
            const ids = result.map((c) => c.id);

            expect(new Set(ids).size).toBe(ids.length);
            for (const id of ids) {
                expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
            }
        });

        it('sorts categories by count descending', async () => {
            const counts = (await runReal()).map((c) => parseInt(c.count, 10));

            expect(counts).toEqual([...counts].sort((a, b) => b - a));
        });

        it('produces clean display names (no double spaces, no camelCase leftovers)', async () => {
            for (const { name } of await runReal()) {
                expect(name).toBe(name.trim());
                expect(name).not.toMatch(/\s{2,}/);
                expect(name).not.toMatch(/[a-z][A-Z]/);
            }
        });

        it('parses the CSV without warnings (quoted commas/newlines in review text)', async () => {
            await runReal();

            expect(warnSpy).not.toHaveBeenCalled();
        });
    });

    describe('extractCategories() as an exported function', () => {
        it('does not write any files when called directly', async () => {
            const mod = await loadScript(csvFromCategories('Dairy'));
            vi.clearAllMocks();

            mod.extractCategories();

            expect(fsMock.writeFileSync).not.toHaveBeenCalled();
            expect(fsMock.mkdirSync).not.toHaveBeenCalled();
        });

        it('re-reads the CSV on every call', async () => {
            const mod = await loadScript(csvFromCategories('Dairy'));

            fsMock.readFileSync.mockReturnValue(csvFromCategories('Snacks', 'Snacks'));
            const result = mod.extractCategories();

            expect(result).toEqual([{ id: 'snacks', name: 'Snacks', count: '2' }]);
        });
    });
});