import { describe, it, expect } from 'vitest';
import { csvDecimalComma, csvFormat } from './csv';

describe('csvFormat', () => {
    it('English: comma separator, decimal point', () => {
        const { sep, row } = csvFormat(false);
        expect(sep).toBe(',');
        expect(row(['Anna', 7.5, 'a,b'])).toBe('Anna,7.5,"a,b"');
    });

    it('Czech-style: semicolon separator, decimal comma; a comma no longer needs quotes', () => {
        const { sep, row } = csvFormat(true);
        expect(sep).toBe(';');
        expect(row(['Anna', 7.25, 'a,b', 'x;y'])).toBe('Anna;7,25;a,b;"x;y"');
    });

    it('neutralises text that Excel would run as a formula', () => {
        const { cell } = csvFormat(false);
        expect(cell('=HYPERLINK("http://x","y")')).toBe(`"'=HYPERLINK(""http://x"",""y"")"`);
        expect(cell('+1')).toBe("'+1");
        expect(cell('-2')).toBe("'-2");
        expect(cell('@SUM(A1)')).toBe("'@SUM(A1)");
        expect(cell('\tx')).toBe("'\tx");
        // Numbers stay numbers, negatives included.
        expect(cell(-2)).toBe('-2');
        expect(cell('Anna')).toBe('Anna');
    });

    it('quotes quotes and every kind of line break', () => {
        const { cell } = csvFormat(true);
        expect(cell('say "hi"')).toBe('"say ""hi"""');
        expect(cell('a\nb')).toBe('"a\nb"');
        expect(cell('a\rb')).toBe('"a\rb"');
    });

    it('only English uses the decimal point', () => {
        expect(csvDecimalComma('en')).toBe(false);
        expect(csvDecimalComma('cs')).toBe(true);
        expect(csvDecimalComma('sk')).toBe(true);
        expect(csvDecimalComma('uk')).toBe(true);
    });
});
