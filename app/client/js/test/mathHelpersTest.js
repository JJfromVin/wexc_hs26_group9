import {test}                                         from "../../../../framework/client/js/util/test.js";
import {mod, clamp, lerp, smoothstep, interpolate, pickRandom} from "../crystal/revUp/mathHelpers.js";

test("mathHelpers: mod")(assert => {
    assert.is(mod(3, 7),   3, "positive values stay");
    assert.is(mod(7, 7),   0, "the count wraps to 0");
    assert.is(mod(-1, 7),  6, "-1 wraps to the end (where -1 % 7 would be -1)");
    assert.is(mod(-8, 7),  6, "more than one round back");
});

test("mathHelpers: clamp, lerp")(assert => {
    assert.is(clamp(5, 0, 10),   5,  "inside stays");
    assert.is(clamp(-1, 0, 10),  0,  "below becomes min");
    assert.is(clamp(11, 0, 10),  10, "above becomes max");
    assert.is(lerp(10, 20, 0),   10, "fraction 0 is from");
    assert.is(lerp(10, 20, 0.5), 15, "fraction 0.5 is halfway");
    assert.is(lerp(10, 20, 1),   20, "fraction 1 is to");
});

test("mathHelpers: smoothstep")(assert => {
    // whole numbers: with decimals like 0.2 the result would be 0.5000000000000001
    assert.is(smoothstep(20, 60, 10), 0,   "below start");
    assert.is(smoothstep(20, 60, 40), 0.5, "halfway");
    assert.is(smoothstep(20, 60, 90), 1,   "above end");
});

test("mathHelpers: interpolate, pickRandom")(assert => {
    const values = [1, 0.5, 0];
    assert.is(interpolate(values, 0),   1,    "position 0");
    assert.is(interpolate(values, 1.5), 0.25, "halfway between values[1] and values[2]");
    assert.is(interpolate(values, 2),   0,    "the last value");
    assert.is(interpolate(values, 9),   0,    "beyond the end stays at the last value");
    assert.is(pickRandom(["only"]),     "only", "a list of one");
    assert.is(["a", "b", "c"].includes(pickRandom(["a", "b", "c"])), true, "an entry of the list");
});
