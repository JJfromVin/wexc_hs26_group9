export {mod, clamp, lerp, smoothstep, interpolate, pickRandom};

/* Small math helpers for the crystal ball animations. */

// remainder that is never negative: mod(-1, 7) = 6, while -1 % 7 = -1
const mod = (value, count) => ((value % count) + count) % count;

// keeps value between min and max
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// the point at fraction (0..1) of the way from "from" to "to"
const lerp = (from, to, fraction) => from + (to - from) * fraction;

// 0 below start, 1 above end, a soft S-curve in between
const smoothstep = (start, end, value) => {
    const fraction = clamp((value - start) / (end - start), 0, 1);
    return fraction * fraction * (3 - 2 * fraction);
};

// value at a fractional position of the list, e.g. 1.5 = halfway between values[1] and values[2]
const interpolate = (values, at) => {
    const i = Math.min(Math.floor(at), values.length - 2);
    return lerp(values[i], values[i + 1], clamp(at - i, 0, 1));
};

// a random entry of the list
const pickRandom = values => values[Math.floor(Math.random() * values.length)];
