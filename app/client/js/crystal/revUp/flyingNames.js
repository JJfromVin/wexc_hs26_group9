import {clamp, lerp, smoothstep, interpolate} from "./mathHelpers.js";
import {scramble, decode}                     from "./textScramble.js";

export {createFlyingNames};

const FLYING_NAME_COUNT = 7;      // the middle name and three on each side
const RING_RADIUS       = 128;    // px in the 340 px effect layer: how far up and down the names fly
const DECODE_MS         = 320;    // a name that changes turns from glyphs into its real letters in this time

// Size and opacity of a flying name, by its distance from the middle (0, 1, 2, 3 slots)
const NAME_SCALE        = [1, 0.84, 0.55, 0.3];
const NAME_OPACITY      = [1, 0.78, 0.3, 0];
const NAME_OPACITY_WILD = [0.9, 0.75, 0.5, 0];

/**
 * The names that fly through the ball while the rev-up spins (the real ring is hidden meanwhile).
 * The faster the spin, the more they blur, streak and turn into glyphs.
 * A name that changes while visible is decoded letter by letter instead of swapped.
 * @param { HTMLElement } container - the .rev-items element
 */
const createFlyingNames = container => {
    const nameElements = Array.from({length: FLYING_NAME_COUNT}, () => {
        const element = document.createElement("div");
        element.className = "rev-item";
        element.slot = null;
        element.decodeStart = null;
        container.append(element);
        return element;
    });

    /**
     * Draws one frame.
     * @param { number } position - ring position in slots (fractional)
     * @param { number } energy   - 0..1
     * @param { (slot: number) => string } nameAt - the name to show at a slot
     * @param { number } now      - frame time in ms
     */
    const render = (position, energy, nameAt, now) => {
        const wild = smoothstep(0.55, 1, energy);
        const centerSlot = Math.round(position);
        const blur = 2.4 * smoothstep(0.35, 1, energy);
        const streak = 7 * smoothstep(0.2, 1, energy);
        const scrambleChance = 0.85 * smoothstep(0.3, 0.95, energy);

        nameElements.forEach((element, i) => {
            const slot = centerSlot + i - 3;
            const offset = slot - position;
            const distance = Math.abs(offset);
            const realName = nameAt(slot);

            if (element.slot !== slot) {
                element.slot = slot; element.shownName = realName; element.decodeStart = null; element.nextScrambleAt = 0;
            } else if (element.shownName !== realName) {
                element.shownName = realName; element.decodeStart = now;     // resolve to real neighbour
            }

            const y = RING_RADIUS
                * Math.sin(clamp(offset * 0.5, -1.55, 1.55));
            element.style.transform =
                `translateY(${y}px) scale(${interpolate(NAME_SCALE, distance)})`;
            element.style.opacity =
                lerp(interpolate(NAME_OPACITY, distance), interpolate(NAME_OPACITY_WILD, distance), wild);
            element.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "";
            element.style.textShadow = streak > 0.2
                ? `0 ${streak}px ${streak}px rgba(185,166,255,.45),`
                + `0 ${-streak}px ${streak}px rgba(185,166,255,.45)`
                : "";

            let text = realName;
            if (element.decodeStart !== null) {
                const progress = (now - element.decodeStart) / DECODE_MS;
                if (progress >= 1) element.decodeStart = null; else text = decode(realName, progress);
            } else if (scrambleChance > 0.01) {
                if (now > element.nextScrambleAt) {
                    element.scrambledText = scramble(realName, scrambleChance);
                    element.nextScrambleAt = now + lerp(90, 40, energy);
                }
                text = element.scrambledText;
            }
            if (element.textContent !== text) element.textContent = text;
        });
    };

    return {render};
};
