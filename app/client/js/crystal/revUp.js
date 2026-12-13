/**
 * "Rev-up shuffle" for the crystal ball.
 * Swipes over the ball or ArrowLeft/ArrowRight add energy, the ring spins, then lands on a
 * random artist that is neither selected nor the one in the middle before. Escape stops early.
 * With reduced motion, a short fade replaces the spin.
 */

import {createClickBlocker} from "./clickBlocker.js";

export { createRevUp }

// Units: energy runs from 0 (still) to 1 (wildest). A "slot" is one name position on the ring.
const CONFIG = {
    // ---- Energy and spinning
    SPEED_MIN:          3,      // slots/s at energy 0 (the slowest spin)
    SPEED_MAX:          24,     // slots/s at energy 1
    DAMPING:            0.9,    // energy lost per second, in proportion to the energy (fast when high)
    FRICTION:           0.04,   // energy lost per second, always the same (stops the last bit)
    REV_LIMIT:          0.6,    // the more energy, the less a push adds: push × (1 − energy)^REV_LIMIT

    // ---- Swipe over the ball (one swipe = one push)
    SWIPE_MIN_PX:       40,     // sideways distance a swipe needs
    SWIPE_AXIS_RATIO:   1.5,    // it must be this many times wider than tall (vertical = page scroll)
    SWIPE_SAMPLE_MS:    80,     // the swipe speed is measured over this last stretch of time
    SWIPE_MIN_SPEED:    0.35,   // px/ms: slower movements are no swipe
    SWIPE_BASE_IMPULSE: 0.10,   // energy of a swipe at the minimum speed
    SWIPE_SPEED_GAIN:   0.12,   // extra energy per px/ms above the minimum speed
    SWIPE_MAX_IMPULSE:  0.40,   // energy of the fastest swipe

    // ---- ArrowLeft / ArrowRight
    KEY_IMPULSE:        0.16,   // energy of one key press
    KEY_REPEAT_IMPULSE: 0.08,   // energy of each repeat while the key is held
    KEY_REPEAT_MS:      90,     // held keys count at most once per this time

    // ---- Landing
    COMMIT_AT:          0.25,   // below this energy the target artist is chosen (Escape jumps here)
    SNAP_AT:            0.08,   // below this energy the spin ends and the glide onto the target starts
    MIN_AHEAD:          3.6,    // slots: the target is at least this far ahead, so the stop looks natural
    GLIDE_S:            0.7,    // seconds: the glide time assumed when predicting where the ring stops
    GLIDE_MIN_S:        0.35,   // seconds: shortest glide
    GLIDE_MAX_S:        1.4,    // seconds: longest glide
    OVERSHOOT:          0.12,   // slots: the glide goes this far past the target ...
    SETTLE_S:           0.26,   // seconds: ... and settles back onto it in this time
    DECODE_MS:          320,    // a name near the target turns from glyphs into its real letters in this time

    // ---- Look
    RING_RADIUS:        128     // px in the 340 px effect layer: how far up and down the names fly
};

// Size and opacity of a flying name, by its distance from the middle (0, 1, 2, 3 slots)
const NAME_SCALE = [1, 0.84, 0.55, 0.3];
const NAME_OPACITY = [1, 0.78, 0.3, 0];
const NAME_OPACITY_WILD = [0.9, 0.75, 0.5, 0];
const GLYPHS = "✦✧⋆☾◇◈∴ΔΣΩΞψ*+ABCDEFGHKMNRSTVXZ";
const LAYER_SIZE = 340;     // coordinate system of the effect layer
const FLYING_NAME_COUNT = 7;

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
const pickRandom = values => values[Math.floor(Math.random() * values.length)];
const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
// replaces each letter with a random glyph, with the given chance (0..1)
const scramble = (text, chance) =>
    [...text].map(ch => ch !== " " && Math.random() < chance ? randomGlyph() : ch).join("");
// shows the text from the left up to progress (0..1), random glyphs after that
const decode = (text, progress) => {
    const textLength = text.length;
    return [...text]
        .map((ch, i) => (i / textLength < progress || ch === " ") ? ch : randomGlyph())
        .join("");
};

/**
 * @param ballElement   the .orb element: gets the swipes and shows the effects
 * @param ringElement   the .artist-ring list, hidden while the names spin
 * @param rootElement   the .crystal-ball section: gets aria-busy and the screen reader messages
 * @param getArtists    () => all artists, in ring order
 * @param getCenteredId () => id of the artist in the middle of the ball
 * @param isSelected    id => true if the artist is selected (the shuffle never lands on it)
 * @param getArtist     id => the current artist, or undefined
 * @param onLanded      artist => put it in the middle (it is not selected)
 * @param onDragStart   () => called when a sideways swipe begins
 */
const createRevUp = ({
    ballElement, ringElement, rootElement, getArtists, getCenteredId, isSelected, getArtist,
    onLanded, onDragStart = () => {}
}) => {
    const spinSpeed = energyLevel => CONFIG.SPEED_MIN + (CONFIG.SPEED_MAX - CONFIG.SPEED_MIN) * energyLevel;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    /* ---------- DOM ---------- */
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

    const nameElements = Array.from({length: FLYING_NAME_COUNT}, () => {
        const element = document.createElement("div");
        element.className = "rev-item";
        element.slot = null;
        element.decodeStart = null;
        namesLayer.append(element);
        return element;
    });

    const liveRegion = document.createElement("div");
    liveRegion.className = "rev-live";
    liveRegion.setAttribute("aria-live", "polite");
    rootElement.append(liveRegion);

    const announce = message => {
        liveRegion.textContent = "";
        setTimeout(() => { liveRegion.textContent = message; }, 30);
    };

    const fitToBall = () => {
        const ballScale = ballElement.clientWidth / LAYER_SIZE || 1;
        layer.style.setProperty("--rev-k", ballScale);
        const scale = Math.min(3, (devicePixelRatio || 1) * ballScale);
        canvas.width = canvas.height = Math.round(LAYER_SIZE * scale);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };
    new ResizeObserver(fitToBall).observe(ballElement);
    fitToBall();

    /* ---------- State ---------- */
    let artists = [];
    let selectedIndexes = new Set();
    let position = 0, energy = 0, direction = 1, state = "idle"; // idle|spinning|landing|settling
    let centeredSlot = 0, centeredIndex = 0;
    let indexBySlot = new Map();
    let landingSlot = null, targetIndex = null, glide = null;
    let kick = 0, swirlAngle = 0, mistAngle = 0, lastPosition = 0;
    let fadeBusy = false, effectsUntil = 0, flashUntil = 0;
    let frameRequest = 0, lastFrameTime = 0, sparklesDue = 0;
    const sparkles = [];

    const artistCount = () => artists.length;
    const artistName = i => artists[i].displayedAs;
    const restingIndexAt = slot => mod(centeredIndex + (slot - centeredSlot), artistCount());
    // where the shuffle may land: not selected, not the artist in the middle now
    const landingCandidates = () => [...Array(artistCount()).keys()]
        .filter(i => !selectedIndexes.has(i) && i !== centeredIndex);
    const fillerCandidates = () => [...Array(artistCount()).keys()].filter(i => !selectedIndexes.has(i));

    const snapshot = () => {
        artists = getArtists();
        const centeredId = getCenteredId();
        centeredIndex = Math.max(0, artists.findIndex(a => a.id === centeredId));
        selectedIndexes = new Set(
            artists.map((a, i) => isSelected(a.id) ? i : -1).filter(i => i >= 0)
        );
    };

    const artistIndexAt = slot => {
        if (indexBySlot.has(slot)) return indexBySlot.get(slot);
        if (state === "idle") return restingIndexAt(slot);
        let index;
        if (landingSlot !== null && Math.abs(slot - landingSlot) <= 3) {
            index = mod(targetIndex + (slot - landingSlot), artistCount());   // real neighbours
        } else {
            index = pickRandom(fillerCandidates());                          // stirred names
        }
        indexBySlot.set(slot, index);
        return index;
    };

    /* ---------- Physics ---------- */
    const startShuffle = newDirection => {
        const currentSlot = Math.round(position);
        indexBySlot.clear();
        for (let k = -4; k <= 4; k++) indexBySlot.set(currentSlot + k, restingIndexAt(currentSlot + k));
        state = "spinning";
        direction = newDirection;
        landingSlot = null;
        namesLayer.classList.remove("gone");
        ringElement.classList.add("revving");
        rootElement.setAttribute("aria-busy", "true");
        announce("Shuffling…");
    };

    const wobble = () => {
        ballElement.classList.remove("rev-wobble");
        void ballElement.offsetWidth;
        ballElement.classList.add("rev-wobble");
        setTimeout(() => ballElement.classList.remove("rev-wobble"), 450);
    };

    // how far the ring will still travel with the energy it has now
    const predictStop = () => {
        let remainingEnergy = energy, distance = 0;
        const dt = 1 / 240;
        while (remainingEnergy >= CONFIG.SNAP_AT) {
            distance += spinSpeed(remainingEnergy) * dt;
            remainingEnergy -= (CONFIG.DAMPING * remainingEnergy + CONFIG.FRICTION) * dt;
        }
        return distance + spinSpeed(remainingEnergy) * CONFIG.GLIDE_S / 2;
    };

    // decides where the ring stops: a random candidate, placed far enough ahead
    const chooseTarget = () => {
        targetIndex = pickRandom(landingCandidates());
        let slot = Math.round(position + direction * predictStop());
        if (direction * (slot - position) < CONFIG.MIN_AHEAD) {
            slot = direction > 0
                ? Math.ceil(position + CONFIG.MIN_AHEAD)
                : Math.floor(position - CONFIG.MIN_AHEAD);
        }
        landingSlot = slot;
        for (let k = -3; k <= 3; k++) {
            if (Math.abs(slot + k - position) > 3.5) indexBySlot.delete(slot + k);
        }
    };

    const startLanding = () => {
        const distance = (landingSlot + direction * CONFIG.OVERSHOOT) - position;
        const speedNow = spinSpeed(energy);
        glide = {
            from: position, distance, elapsed: 0, settleElapsed: 0,
            duration: clamp(2 * Math.abs(distance) / speedNow, CONFIG.GLIDE_MIN_S, CONFIG.GLIDE_MAX_S)
        };
        state = "landing";
    };

    const burstSparkles = () => {
        for (let i = 0; i < 18; i++) {
            sparkles.push({
                angle: Math.random() * 6.283, radius: 8, angularSpeed: 0,
                radialSpeed: 90 + Math.random() * 90, age: 0,
                life: 0.55 + Math.random() * 0.3, size: 1 + Math.random() * 1.6
            });
        }
    };

    const finishLanding = now => {
        const landedIndex = targetIndex;
        state = "idle";
        position = 0;
        energy = 0;
        centeredSlot = 0;
        centeredIndex = landedIndex;
        indexBySlot.clear();
        landingSlot = null;
        ringElement.classList.remove("revving");
        rootElement.removeAttribute("aria-busy");
        namesLayer.classList.add("gone");

        band.classList.add("flash");
        flashUntil = now + 450;
        effectsUntil = now + 800;
        burstSparkles();

        const artist = getArtist(artists[landedIndex].id) ?? artists[landedIndex];
        onLanded(artist);
        announce(`Landed on ${artist.displayedAs}. Press Enter to choose.`);
    };

    const step = (dt, now) => {
        const decay = () => {
            energy = Math.max(0, energy - (CONFIG.DAMPING * energy + CONFIG.FRICTION) * dt);
        };

        if (state === "spinning") {
            position += direction * spinSpeed(energy) * dt;
            decay();
            if (landingSlot === null && energy < CONFIG.COMMIT_AT) chooseTarget();
            if (energy < CONFIG.SNAP_AT) startLanding();
        } else if (state === "landing") {
            glide.elapsed += dt;
            const progress = clamp(glide.elapsed / glide.duration, 0, 1);
            position = glide.from + glide.distance * (1 - (1 - progress) * (1 - progress));
            decay();
            if (progress >= 1) state = "settling";
        } else if (state === "settling") {
            glide.settleElapsed += dt;
            const progress = clamp(glide.settleElapsed / CONFIG.SETTLE_S, 0, 1);
            position = lerp(glide.from + glide.distance, landingSlot,
                0.5 - 0.5 * Math.cos(Math.PI * progress));
            decay();
            if (progress >= 1) finishLanding(now);
        }
        kick *= Math.exp(-dt * 7);

        if (flashUntil && now > flashUntil) {
            flashUntil = 0;
            band.classList.remove("flash");
        }
    };

    /* ---------- Reduced motion ---------- */
    const reducedShuffle = () => {
        if (fadeBusy || state !== "idle") return;

        snapshot();
        const candidates = landingCandidates();
        if (candidates.length === 0) {
            wobble();
            return;
        }

        fadeBusy = true;
        rootElement.setAttribute("aria-busy", "true");
        announce("Shuffling…");

        ringElement.style.transition = "opacity .15s ease";
        ringElement.style.opacity = "0";

        setTimeout(() => {
            const artist = artists[pickRandom(candidates)];
            onLanded(artist);
            ringElement.style.transition = "opacity .2s ease";
            ringElement.style.opacity = "1";
            rootElement.removeAttribute("aria-busy");
            announce(`Landed on ${artist.displayedAs}. Press Enter to choose.`);

            setTimeout(() => {
                fadeBusy = false;
                ringElement.style.transition = "";
                ringElement.style.opacity = "";
            }, 220);
        }, 160);
    };

    /* ---------- Sparkles ---------- */
    const spawnSparkles = (energyLevel, dt) => {
        sparklesDue += 70 * Math.pow(energyLevel, 1.5) * dt;
        while (sparklesDue >= 1 && sparkles.length < 140) {
            sparklesDue--;
            sparkles.push({
                angle: Math.random() * 6.283,
                radius: 140 + Math.random() * 25,
                angularSpeed: direction * (1.2 + 3.5 * energyLevel) * (0.5 + Math.random() * 0.5),
                radialSpeed: -(25 + 90 * energyLevel) * (0.6 + Math.random() * 0.4),
                age: 0, life: 0.8 + Math.random() * 0.7,
                size: 0.8 + Math.random() * 1.8
            });
        }
    };

    // each sparkle is a four-pointed star: a tall and a wide diamond
    const drawSparkles = dt => {
        ctx.clearRect(0, 0, LAYER_SIZE, LAYER_SIZE);
        for (let i = sparkles.length - 1; i >= 0; i--) {
            const sparkle = sparkles[i];
            sparkle.age += dt;
            sparkle.angle += sparkle.angularSpeed * dt;
            sparkle.radius += sparkle.radialSpeed * dt;
            if (sparkle.age > sparkle.life || sparkle.radius < 4) {
                sparkles.splice(i, 1);
                continue;
            }
            const x = LAYER_SIZE / 2 + Math.cos(sparkle.angle) * sparkle.radius;
            const y = LAYER_SIZE / 2 + Math.sin(sparkle.angle) * sparkle.radius;
            ctx.globalAlpha = Math.sin(Math.PI * sparkle.age / sparkle.life);
            ctx.fillStyle = Math.random() < 0.15 ? "#F4F1FF" : "#B9A6FF";
            ctx.beginPath();
            ctx.moveTo(x, y - sparkle.size * 2);
            ctx.lineTo(x + sparkle.size * 0.5, y);
            ctx.lineTo(x, y + sparkle.size * 2);
            ctx.lineTo(x - sparkle.size * 0.5, y);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(x - sparkle.size * 2, y);
            ctx.lineTo(x, y + sparkle.size * 0.5);
            ctx.lineTo(x + sparkle.size * 2, y);
            ctx.lineTo(x, y - sparkle.size * 0.5);
            ctx.closePath();
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    };

    /* ---------- Render ---------- */
    const render = (dt, now) => {
        const wild = smoothstep(0.55, 1, energy);
        const velocity = (position - lastPosition) / Math.max(dt, 1e-3);
        lastPosition = position;
        const centerSlot = Math.round(position);
        const blur = 2.4 * smoothstep(0.35, 1, energy);
        const streak = 7 * smoothstep(0.2, 1, energy);
        const scrambleChance = 0.85 * smoothstep(0.3, 0.95, energy);

        nameElements.forEach((element, i) => {
            const slot = centerSlot + i - 3;
            const offset = slot - position;
            const distance = Math.abs(offset);
            const realName = artistName(artistIndexAt(slot));

            if (element.slot !== slot) {
                element.slot = slot; element.shownName = realName; element.decodeStart = null; element.nextScrambleAt = 0;
            } else if (element.shownName !== realName) {
                element.shownName = realName; element.decodeStart = now;     // resolve to real neighbour
            }

            const y = CONFIG.RING_RADIUS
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
                const progress = (now - element.decodeStart) / CONFIG.DECODE_MS;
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

        ballElement.style.setProperty("--rev-glow-r", (12 + 48 * energy) + "px");
        ballElement.style.setProperty("--rev-glow-a", (0.25 + 0.5 * energy).toFixed(3));

        swirlAngle += velocity * 14 * dt;
        swirl.style.transform = `rotate(${swirlAngle}deg)`;
        swirl.style.opacity = 0.55 * smoothstep(0.25, 0.8, energy);

        mistAngle += (4 + 40 * energy) * dt;
        mist.style.opacity = 0.15 + 0.4 * energy;
        mist.style.transform = `rotate(${mistAngle}deg) scale(${1 + 0.08 * energy})`;

        band.style.opacity = state === "idle" ? "" : 1 - 0.5 * wild;

        const shake = wild * 1.6;                 // ±0.8 px shake
        ballElement.style.transform =
            `translate(${(Math.random() - .5) * shake}px,${(Math.random() - .5) * shake}px)`
            + ` scale(${1 + 0.03 * kick}) rotate(${direction * 3 * kick}deg)`;

        spawnSparkles(energy, dt);
        drawSparkles(dt);
    };

    const isAnimating = now =>
        state !== "idle" || sparkles.length > 0 || now < effectsUntil;

    const loop = now => {
        const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
        lastFrameTime = now;
        step(dt, now);
        render(dt, now);

        if (isAnimating(now)) {
            frameRequest = requestAnimationFrame(loop);
        } else {
            frameRequest = 0;
            layer.classList.remove("on");
            band.classList.remove("flash");
            ballElement.classList.remove("rev-active");
            ballElement.style.transform = "";
            ballElement.style.removeProperty("--rev-glow-r");
            ballElement.style.removeProperty("--rev-glow-a");
        }
    };

    const wake = () => {
        if (frameRequest) return;
        layer.classList.add("on");
        ballElement.classList.add("rev-active");
        lastFrameTime = performance.now();
        frameRequest = requestAnimationFrame(loop);
    };

    /* ---------- Public inputs ---------- */
    const isBusy = () => state !== "idle" || fadeBusy;

    // adds energy (strength 0..1) and spins in the given direction (1 or -1)
    const impulse = (strength, newDirection = 1) => {
        if (reducedMotion.matches) {
            reducedShuffle();
            return;
        }

        if (state === "idle") {
            if (fadeBusy) return;
            snapshot();
            if (artists.length < 2 || landingCandidates().length === 0) {
                wobble();
                return;
            }
            position = 0;
            centeredSlot = 0;
            startShuffle(newDirection);
        } else if (state === "landing" || state === "settling") {
            state = "spinning";
        }

        landingSlot = null;                      // new energy re-opens the draw
        energy = Math.min(1, energy + strength * Math.pow(1 - clamp(energy, 0, 1), CONFIG.REV_LIMIT));
        kick = 1;
        wake();
    };

    let lastKeyTime = 0;

    /** @returns true if the key was consumed */
    const handleKey = event => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            const now = performance.now();
            if (event.repeat && now - lastKeyTime < CONFIG.KEY_REPEAT_MS) return true;
            lastKeyTime = now;
            impulse(
                event.repeat ? CONFIG.KEY_REPEAT_IMPULSE : CONFIG.KEY_IMPULSE,
                event.key === "ArrowRight" ? 1 : -1
            );
            return true;
        }

        if (event.key === "Escape" && state === "spinning") {
            energy = Math.min(energy, CONFIG.COMMIT_AT - 0.001);
            return true;
        }

        return false;
    };

    /* ---------- Swipe input ---------- */
    let swipe = null;
    const blockOrbClicks = createClickBlocker(ballElement);

    ballElement.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0) return;
        swipe = {
            id: event.pointerId,
            startX: event.clientX, startY: event.clientY,
            refX: event.clientX, refY: event.clientY,
            direction: 0, captured: false, fired: false,
            samples: [{t: event.timeStamp, x: event.clientX}]
        };
    });

    ballElement.addEventListener("pointermove", event => {
        if (!swipe || event.pointerId !== swipe.id) return;

        const x = event.clientX, y = event.clientY, now = event.timeStamp;

        swipe.samples.push({t: now, x});
        while (
            swipe.samples.length > 2 &&
            now - swipe.samples[1].t >= CONFIG.SWIPE_SAMPLE_MS
        ) {
            swipe.samples.shift();
        }

        if (
            !swipe.captured &&
            Math.abs(x - swipe.startX) > 12 &&
            Math.abs(x - swipe.startX) > Math.abs(y - swipe.startY)
        ) {
            swipe.captured = true;
            ballElement.setPointerCapture(event.pointerId);
            onDragStart();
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
            Math.abs(dx) < CONFIG.SWIPE_MIN_PX ||
            Math.abs(dx) < CONFIG.SWIPE_AXIS_RATIO * Math.abs(dy)
        ) {
            return;
        }

        const oldestSample = swipe.samples[0];
        const speedX = (x - oldestSample.x) / Math.max(1, now - oldestSample.t);

        if (
            Math.abs(speedX) < CONFIG.SWIPE_MIN_SPEED ||
            Math.sign(speedX) !== Math.sign(dx)
        ) {
            return;
        }

        const strength = clamp(
            CONFIG.SWIPE_BASE_IMPULSE
            + CONFIG.SWIPE_SPEED_GAIN * (Math.abs(speedX) - CONFIG.SWIPE_MIN_SPEED),
            CONFIG.SWIPE_BASE_IMPULSE,
            CONFIG.SWIPE_MAX_IMPULSE
        );

        swipe.direction = Math.sign(dx);
        swipe.refX = x;
        swipe.refY = y;
        swipe.fired = true;
        impulse(strength, swipe.direction);
    });

    const endPointer = event => {
        if (!swipe || event.pointerId !== swipe.id) return;
        if (ballElement.hasPointerCapture(event.pointerId)) {
            ballElement.releasePointerCapture(event.pointerId);
        }
        if (swipe.captured || swipe.fired) {
            blockOrbClicks();
        }
        swipe = null;
    };

    ballElement.addEventListener("pointerup", endPointer);
    ballElement.addEventListener("pointercancel", endPointer);

    return {isBusy, handleKey};
};
