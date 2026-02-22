export const DATA_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQky0LBR7a4gCjmB1OPWErZf6hmqdcZhKoaBAq6uBQlUR4XluUj15L_hWD4UGogIYWShCQ4fWeUaDkF/pub?output=csv";

export let CardsConfig = [];

function parseCSV(text) {
    const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');
    if (lines.length < 2) return [];

    const headers = lines[0].split(',');
    const result = [];

    for (let i = 1; i < lines.length; i++) {
        const rowStr = lines[i];
        const values = [];
        let currentVal = '';
        let inQuotes = false;

        for (let j = 0; j < rowStr.length; j++) {
            const char = rowStr[j];
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                values.push(currentVal.trim());
                currentVal = '';
            } else {
                currentVal += char;
            }
        }
        values.push(currentVal.trim());

        const obj = {};
        headers.forEach((h, idx) => {
            obj[h.trim()] = values[idx] || '';
        });
        result.push(obj);
    }
    return result;
}

export async function loadCards() {
    try {
        const res = await fetch(DATA_URL);
        const text = await res.text();
        CardsConfig = parseCSV(text);
        console.log("Loaded CardsConfig:", CardsConfig);
        return CardsConfig;
    } catch (e) {
        console.error("Failed to load cards config:", e);
        return [];
    }
}
