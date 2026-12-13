import {test}         from "../../../../framework/client/js/util/test.js";
import {romanNumeral} from "../artistLibrary.js";

test("artistLibrary: romanNumeral")(assert => {
    assert.is(romanNumeral(1),    "I",         "one");
    assert.is(romanNumeral(3),    "III",       "symbols repeat");
    assert.is(romanNumeral(4),    "IV",        "subtractive four");
    assert.is(romanNumeral(9),    "IX",        "subtractive nine");
    assert.is(romanNumeral(14),   "XIV",       "tens and ones combine");
    assert.is(romanNumeral(40),   "XL",        "subtractive forty");
    assert.is(romanNumeral(90),   "XC",        "subtractive ninety");
    assert.is(romanNumeral(400),  "CD",        "subtractive four hundred");
    assert.is(romanNumeral(1994), "MCMXCIV",   "every subtractive pair at once");
    assert.is(romanNumeral(3999), "MMMCMXCIX", "largest classic numeral");
});
