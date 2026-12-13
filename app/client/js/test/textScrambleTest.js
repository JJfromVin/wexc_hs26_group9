import {test}                     from "../../../../framework/client/js/util/test.js";
import {GLYPHS, scramble, decode} from "../crystal/revUp/textScramble.js";

// lowercase letters are not among the glyphs, so a replaced letter is easy to spot
const isGlyph = ch => GLYPHS.includes(ch);

test("textScramble: scramble")(assert => {
    assert.is(scramble("frida kahlo", 0), "frida kahlo", "chance 0 changes nothing");
    const scrambled = scramble("frida kahlo", 1);
    assert.is(scrambled.length,  11,  "same length");
    assert.is(scrambled[5],      " ", "the space stays");
    assert.is([...scrambled].filter(ch => ch !== " ").every(isGlyph), true, "chance 1 replaces every letter");
});

test("textScramble: decode")(assert => {
    assert.is(decode("frida kahlo", 1), "frida kahlo", "progress 1 shows the real name");
    const half = decode("abcd", 0.5);
    assert.is(half.slice(0, 2),                "ab", "the left half is real");
    assert.is([...half.slice(2)].every(isGlyph), true, "the right half is glyphs");
    assert.is(decode("ab cd", 0)[2],           " ",  "the space stays");
});
