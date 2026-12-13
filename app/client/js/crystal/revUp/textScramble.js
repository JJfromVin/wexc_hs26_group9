export {GLYPHS, scramble, decode};

/* The "magic letters" effect of the spinning names: letters turn into glyphs and back. */

const GLYPHS = "✦✧⋆☾◇◈∴ΔΣΩΞψ*+ABCDEFGHKMNRSTVXZ";

const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

// replaces each letter with a random glyph, with the given chance (0..1); spaces stay
const scramble = (text, chance) =>
    [...text].map(ch => ch !== " " && Math.random() < chance ? randomGlyph() : ch).join("");

// shows the text from the left up to progress (0..1), random glyphs after that; spaces stay
const decode = (text, progress) => {
    const textLength = text.length;
    return [...text]
        .map((ch, i) => (i / textLength < progress || ch === " ") ? ch : randomGlyph())
        .join("");
};
