import {createSparkles}    from "./sparkles.js";
import {createFlyingNames} from "./flyingNames.js";
import {smoothstep}        from "./mathHelpers.js";

export {createBallEffects};

const LAYER_SIZE   = 340;    // coordinate system of the effect layer, scaled to the real ball size
const FLASH_MS     = 450;    // the band behind the middle name flashes this long after landing
const AFTERGLOW_MS = 800;    // the effects keep running this long after landing
const WOBBLE_MS    = 450;    // same as the rev-wobble animation in crystal-ball.css

/**
 * Everything the rev-up shuffle looks like inside the ball: mist, swirl, the band behind the middle name,
 * the flying names, sparkles, glow, shake and the wobble. It only draws; the shuffle decides what happens.
 * The CSS is in crystal-ball.css, section "Rev-up shuffle".
 * @param { HTMLElement } ballElement - the .orb element
 */
const createBallEffects = ballElement => {
    const layer = document.createElement("div");
    layer.className = "rev-layer";
    layer.setAttribute("aria-hidden", "true");
    layer.innerHTML = `
        <div class="rev-mist"></div>
        <div class="rev-swirl"></div>
        <div class="rev-band"></div>
        <div class="rev-items"></div>
        <canvas class="rev-fx"></canvas>`;
    ballElement.append(layer);

    const mist = layer.querySelector(".rev-mist");
    const swirl = layer.querySelector(".rev-swirl");
    const band = layer.querySelector(".rev-band");
    const namesLayer = layer.querySelector(".rev-items");
    const canvas = layer.querySelector(".rev-fx");
    const ctx = canvas.getContext("2d");
    const sparkles = createSparkles(ctx, LAYER_SIZE);

    const flyingNames = createFlyingNames(namesLayer);

    const fitToBall = () => {
        const ballScale = ballElement.clientWidth / LAYER_SIZE || 1;
        layer.style.setProperty("--rev-k", ballScale);
        const scale = Math.min(3, (devicePixelRatio || 1) * ballScale);
        canvas.width = canvas.height = Math.round(LAYER_SIZE * scale);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };
    new ResizeObserver(fitToBall).observe(ballElement);
    fitToBall();

    let kick = 0, swirlAngle = 0, mistAngle = 0, lastPosition = 0;
    let effectsUntil = 0, flashUntil = 0;

    // the layer becomes visible (before the first frame)
    const start = () => {
        layer.classList.add("on");
        ballElement.classList.add("rev-active");
    };

    // the layer hides and the ball gets its normal look back (after the last frame)
    const stop = () => {
        layer.classList.remove("on");
        band.classList.remove("flash");
        ballElement.classList.remove("rev-active");
        ballElement.style.transform = "";
        ballElement.style.removeProperty("--rev-glow-r");
        ballElement.style.removeProperty("--rev-glow-a");
    };

    // a push: a short jolt of the ball
    const push = () => kick = 1;

    // the spin begins: the flying names take over from the real ring
    const showNames = () => namesLayer.classList.remove("gone");

    // the ring has landed: names away, flash and a burst of sparkles
    const landed = now => {
        namesLayer.classList.add("gone");
        band.classList.add("flash");
        flashUntil = now + FLASH_MS;
        effectsUntil = now + AFTERGLOW_MS;
        sparkles.burst();
    };

    // "nothing to land on": the ball shakes its head
    const wobble = () => {
        ballElement.classList.remove("rev-wobble");
        void ballElement.offsetWidth;                // restarts the CSS animation
        ballElement.classList.add("rev-wobble");
        setTimeout(() => ballElement.classList.remove("rev-wobble"), WOBBLE_MS);
    };

    // true while something is still moving: sparkles or the afterglow
    const isAnimating = now => !sparkles.isEmpty() || now < effectsUntil;

    /**
     * Draws one frame.
     * @param { number } dt  - seconds since the last frame
     * @param { number } now - frame time in ms
     * @param { Object } spin
     * @param { number } spin.position  - ring position in slots
     * @param { number } spin.energy    - 0..1
     * @param { number } spin.direction - 1 or -1
     * @param { boolean } spin.spinning - false when idle
     * @param { (slot: number) => string } spin.nameAt - the name to show at a slot
     */
    const render = (dt, now, {position, energy, direction, spinning, nameAt}) => {
        kick *= Math.exp(-dt * 7);

        if (flashUntil && now > flashUntil) {
            flashUntil = 0;
            band.classList.remove("flash");
        }

        const wild = smoothstep(0.55, 1, energy);
        const velocity = (position - lastPosition) / Math.max(dt, 1e-3);
        lastPosition = position;
        flyingNames.render(position, energy, nameAt, now);

        ballElement.style.setProperty("--rev-glow-r", (12 + 48 * energy) + "px");
        ballElement.style.setProperty("--rev-glow-a", (0.25 + 0.5 * energy).toFixed(3));

        swirlAngle += velocity * 14 * dt;
        swirl.style.transform = `rotate(${swirlAngle}deg)`;
        swirl.style.opacity = 0.55 * smoothstep(0.25, 0.8, energy);

        mistAngle += (4 + 40 * energy) * dt;
        mist.style.opacity = 0.15 + 0.4 * energy;
        mist.style.transform = `rotate(${mistAngle}deg) scale(${1 + 0.08 * energy})`;

        band.style.opacity = spinning ? 1 - 0.5 * wild : "";

        const shake = wild * 1.6;                 // ±0.8 px shake
        ballElement.style.transform =
            `translate(${(Math.random() - .5) * shake}px,${(Math.random() - .5) * shake}px)`
            + ` scale(${1 + 0.03 * kick}) rotate(${direction * 3 * kick}deg)`;

        sparkles.spawn(energy, direction, dt);
        sparkles.draw(dt);
    };

    return {start, stop, push, showNames, landed, wobble, isAnimating, render};
};
