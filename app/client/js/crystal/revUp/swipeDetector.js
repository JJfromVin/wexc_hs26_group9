import {createClickBlocker} from "../util/clickBlocker.js";

export {createSwipeDetector};

const SWIPE_CAPTURE_PX   = 12;    // sideways movement after which the element keeps the pointer
const SWIPE_MIN_PX       = 40;    // sideways distance a swipe needs
const SWIPE_AXIS_RATIO   = 1.5;   // it must be this many times wider than tall (vertical = page scroll)
const SWIPE_SAMPLE_MS    = 80;    // the swipe speed is measured over this last stretch of time
const SWIPE_MIN_SPEED    = 0.35;  // px/ms: slower movements are no swipe
const SWIPE_BASE_IMPULSE = 0.10;  // strength of a swipe at the minimum speed
const SWIPE_SPEED_GAIN   = 0.12;  // extra strength per px/ms above the minimum speed
const SWIPE_MAX_IMPULSE  = 0.40;  // strength of the fastest swipe

/**
 * Detects fast sideways swipes over an element. Swiping back and forth without lifting
 * the finger counts as several swipes. Vertical movement is left to the page (scrolling).
 * After a swipe, the click the browser fires on release is blocked.
 * @param { HTMLElement } element
 * @param { Object } callbacks
 * @param { () => void } callbacks.onSwipeStart - the pointer moved sideways far enough to be a swipe
 * @param { (strength: number, direction: number) => void } callbacks.onSwipe
 *        strength 0.10 .. 0.40 (faster = stronger), direction 1 = right, -1 = left
 */
const createSwipeDetector = (element, {onSwipeStart, onSwipe}) => {
    let swipe = null;
    const blockClicks = createClickBlocker(element);

    element.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0) return;
        swipe = {
            id: event.pointerId,
            startX: event.clientX, startY: event.clientY,
            refX: event.clientX, refY: event.clientY,
            direction: 0, captured: false, fired: false,
            samples: [{t: event.timeStamp, x: event.clientX}]
        };
    });

    element.addEventListener("pointermove", event => {
        if (!swipe || event.pointerId !== swipe.id) return;

        const x = event.clientX, y = event.clientY, now = event.timeStamp;

        // keep the positions of the last SWIPE_SAMPLE_MS, to measure the speed
        swipe.samples.push({t: now, x});
        while (
            swipe.samples.length > 2 &&
            now - swipe.samples[1].t >= SWIPE_SAMPLE_MS
        ) {
            swipe.samples.shift();
        }

        // clearly sideways: keep getting the pointer, even outside the element
        if (
            !swipe.captured &&
            Math.abs(x - swipe.startX) > SWIPE_CAPTURE_PX &&
            Math.abs(x - swipe.startX) > Math.abs(y - swipe.startY)
        ) {
            swipe.captured = true;
            element.setPointerCapture(event.pointerId);
            onSwipeStart();
        }

        let dx = x - swipe.refX;

        if (swipe.direction !== 0 && dx * swipe.direction > 0) {   // still travelling on
            swipe.refX = x;
            swipe.refY = y;
            return;
        }

        const dy = y - swipe.refY;
        dx = x - swipe.refX;

        if (
            Math.abs(dx) < SWIPE_MIN_PX ||
            Math.abs(dx) < SWIPE_AXIS_RATIO * Math.abs(dy)
        ) {
            return;
        }

        const oldestSample = swipe.samples[0];
        const speedX = (x - oldestSample.x) / Math.max(1, now - oldestSample.t);

        if (
            Math.abs(speedX) < SWIPE_MIN_SPEED ||
            Math.sign(speedX) !== Math.sign(dx)
        ) {
            return;
        }

        const strength = Math.max(SWIPE_BASE_IMPULSE, Math.min(SWIPE_MAX_IMPULSE,
            SWIPE_BASE_IMPULSE
            + SWIPE_SPEED_GAIN * (Math.abs(speedX) - SWIPE_MIN_SPEED)
        ));

        swipe.direction = Math.sign(dx);
        swipe.refX = x;
        swipe.refY = y;
        swipe.fired = true;
        onSwipe(strength, swipe.direction);
    });

    const endPointer = event => {
        if (!swipe || event.pointerId !== swipe.id) return;
        if (element.hasPointerCapture(event.pointerId)) {
            element.releasePointerCapture(event.pointerId);
        }
        if (swipe.captured || swipe.fired) {
            blockClicks();
        }
        swipe = null;
    };

    element.addEventListener("pointerup", endPointer);
    element.addEventListener("pointercancel", endPointer);
};
