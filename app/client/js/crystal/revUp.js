/**
 * "Rev-up shuffle" for the crystal ball.
 * Swipes over the ball or ArrowLeft/ArrowRight add energy, the ring spins, then lands on a
 * random artist that is neither selected nor the one in the middle before. Escape stops early.
 * With reduced motion, a short fade replaces the spin.
 */

import {createClickBlocker} from "./clickBlocker.js";

export { createRevUp }

const REVUP_CONFIG = {
    // Energy & motion
    SPEED_MIN: 3,            // items/s while spinning at energy ≈ 0
    SPEED_MAX: 24,           // items/s at energy 1
    DAMPING: 0.9,            // 1/s
    FRICTION: 0.04,          // energy/s
    REV_LIMIT: 0.6,          // applied impulse = raw × (1 − E)^REV_LIMIT
    // Swipe input
    SWIPE_MIN_PX: 40,
    SWIPE_MIN_SPEED: 0.35,   // px/ms over the last SWIPE_SAMPLE_MS
    SWIPE_SAMPLE_MS: 80,
    SWIPE_AXIS_RATIO: 1.5,
    SWIPE_BASE_IMPULSE: 0.10,
    SWIPE_SPEED_GAIN: 0.12,
    SWIPE_MAX_IMPULSE: 0.40,
    // Keyboard
    KEY_IMPULSE: 0.16,
    KEY_REPEAT_IMPULSE: 0.08,
    KEY_REPEAT_MS: 90,
    // Landing
    COMMIT_AT: 0.25,
    SNAP_AT: 0.08,
    MIN_AHEAD: 3.6,
    GLIDE_S: 0.7,
    GLIDE_MIN_S: 0.35,
    GLIDE_MAX_S: 1.4,
    OVERSHOOT: 0.12,
    SETTLE_S: 0.26,
    DECODE_MS: 320,
    // Look
    RING_RADIUS: 128
};

const SCALES = [1, 0.84, 0.55, 0.3];
const OPAC = [1, 0.78, 0.3, 0];
const OPAC_WILD = [0.9, 0.75, 0.5, 0];
const GLYPHS = "✦✧⋆☾◇◈∴ΔΣΩΞψ*+ABCDEFGHKMNRSTVXZ";
const SIZE = 340;           // coordinate system of the effect layer
const ITEM_COUNT = 7;

const mod = (a, n) => ((a % n) + n) % n;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
};
const table = (arr, a) => {
    const i = Math.min(Math.floor(a), arr.length - 2);
    return lerp(arr[i], arr[i + 1], clamp(a - i, 0, 1));
};
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const rndGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
const scramble = (s, p) =>
    [...s].map(ch => ch !== " " && Math.random() < p ? rndGlyph() : ch).join("");
const decode = (s, t) => {
    const n = s.length;
    return [...s]
        .map((ch, i) => (i / n < t || ch === " ") ? ch : rndGlyph())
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
    const P = REVUP_CONFIG;
    const speed = e => P.SPEED_MIN + (P.SPEED_MAX - P.SPEED_MIN) * e;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");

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
    const itemsEl = layer.querySelector(".rev-items");
    const cv = layer.querySelector(".rev-fx");
    const ctx = cv.getContext("2d");

    const els = Array.from({length: ITEM_COUNT}, () => {
        const d = document.createElement("div");
        d.className = "rev-item";
        d.slot = null;
        d.dec = null;
        itemsEl.append(d);
        return d;
    });

    const live = document.createElement("div");
    live.className = "rev-live";
    live.setAttribute("aria-live", "polite");
    rootElement.append(live);

    const announce = msg => {
        live.textContent = "";
        setTimeout(() => { live.textContent = msg; }, 30);
    };

    const fit = () => {
        const k = ballElement.clientWidth / SIZE || 1;
        layer.style.setProperty("--rev-k", k);
        const scale = Math.min(3, (devicePixelRatio || 1) * k);
        cv.width = cv.height = Math.round(SIZE * scale);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };
    new ResizeObserver(fit).observe(ballElement);
    fit();

    /* ---------- State ---------- */
    let artists = [];
    let selectedIndexes = new Set();
    let pos = 0, E = 0, dir = 1, state = "idle"; // idle|spinning|landing|settling
    let centeredSlot = 0, centeredIndex = 0;
    let slotMap = new Map();
    let landingSlot = null, target = null, land = null;
    let kick = 0, swirlA = 0, mistA = 0, lastPos = 0;
    let rmBusy = false, linger = 0, flashUntil = 0;
    let raf = 0, last = 0, spawnAcc = 0;
    const parts = [];

    const artistCount = () => artists.length;
    const artistName = i => artists[i].displayedAs;
    const restingIndexAt = s => mod(centeredIndex + (s - centeredSlot), artistCount());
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

    const artistIndexAt = s => {
        if (slotMap.has(s)) return slotMap.get(s);
        if (state === "idle") return restingIndexAt(s);
        let it;
        if (landingSlot !== null && Math.abs(s - landingSlot) <= 3) {
            it = mod(target + (s - landingSlot), artistCount());   // real neighbours
        } else {
            it = pick(fillerCandidates());                        // stirred names
        }
        slotMap.set(s, it);
        return it;
    };

    /* ---------- Physics ---------- */
    const startShuffle = d => {
        const base = Math.round(pos);
        slotMap.clear();
        for (let k = -4; k <= 4; k++) slotMap.set(base + k, restingIndexAt(base + k));
        state = "spinning";
        dir = d;
        landingSlot = null;
        itemsEl.classList.remove("gone");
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

    const predictStop = () => {
        let e = E, d = 0;
        const dt = 1 / 240;
        while (e >= P.SNAP_AT) {
            d += speed(e) * dt;
            e -= (P.DAMPING * e + P.FRICTION) * dt;
        }
        return d + speed(e) * P.GLIDE_S / 2;
    };

    const commit = () => {
        target = pick(landingCandidates());
        let s = Math.round(pos + dir * predictStop());
        if (dir * (s - pos) < P.MIN_AHEAD) {
            s = dir > 0
                ? Math.ceil(pos + P.MIN_AHEAD)
                : Math.floor(pos - P.MIN_AHEAD);
        }
        landingSlot = s;
        for (let k = -3; k <= 3; k++) {
            if (Math.abs(s + k - pos) > 3.5) slotMap.delete(s + k);
        }
    };

    const startLanding = () => {
        const D = (landingSlot + dir * P.OVERSHOOT) - pos;
        const v = speed(E);
        land = {
            from: pos, D, t: 0, st: 0,
            T: clamp(2 * Math.abs(D) / v, P.GLIDE_MIN_S, P.GLIDE_MAX_S)
        };
        state = "landing";
    };

    const burst = () => {
        for (let i = 0; i < 18; i++) {
            parts.push({
                a: Math.random() * 6.283, r: 8, va: 0,
                vr: 90 + Math.random() * 90, age: 0,
                life: 0.55 + Math.random() * 0.3, s: 1 + Math.random() * 1.6
            });
        }
    };

    const finishLanding = now => {
        const idx = target;
        state = "idle";
        pos = 0;
        E = 0;
        centeredSlot = 0;
        centeredIndex = idx;
        slotMap.clear();
        landingSlot = null;
        ringElement.classList.remove("revving");
        rootElement.removeAttribute("aria-busy");
        itemsEl.classList.add("gone");

        band.classList.add("flash");
        flashUntil = now + 450;
        linger = now + 800;
        burst();

        const artist = getArtist(artists[idx].id) ?? artists[idx];
        onLanded(artist);
        announce(`Landed on ${artist.displayedAs}. Press Enter to choose.`);
    };

    const step = (dt, now) => {
        const decay = () => {
            E = Math.max(0, E - (P.DAMPING * E + P.FRICTION) * dt);
        };

        if (state === "spinning") {
            pos += dir * speed(E) * dt;
            decay();
            if (landingSlot === null && E < P.COMMIT_AT) commit();
            if (E < P.SNAP_AT) startLanding();
        } else if (state === "landing") {
            land.t += dt;
            const u = clamp(land.t / land.T, 0, 1);
            pos = land.from + land.D * (1 - (1 - u) * (1 - u));
            decay();
            if (u >= 1) state = "settling";
        } else if (state === "settling") {
            land.st += dt;
            const u = clamp(land.st / P.SETTLE_S, 0, 1);
            pos = lerp(land.from + land.D, landingSlot,
                0.5 - 0.5 * Math.cos(Math.PI * u));
            decay();
            if (u >= 1) finishLanding(now);
        }
        kick *= Math.exp(-dt * 7);

        if (flashUntil && now > flashUntil) {
            flashUntil = 0;
            band.classList.remove("flash");
        }
    };

    /* ---------- Reduced motion ---------- */
    const reducedShuffle = () => {
        if (rmBusy || state !== "idle") return;

        snapshot();
        const candidates = landingCandidates();
        if (candidates.length === 0) {
            wobble();
            return;
        }

        rmBusy = true;
        rootElement.setAttribute("aria-busy", "true");
        announce("Shuffling…");

        ringElement.style.transition = "opacity .15s ease";
        ringElement.style.opacity = "0";

        setTimeout(() => {
            const artist = artists[pick(candidates)];
            onLanded(artist);
            ringElement.style.transition = "opacity .2s ease";
            ringElement.style.opacity = "1";
            rootElement.removeAttribute("aria-busy");
            announce(`Landed on ${artist.displayedAs}. Press Enter to choose.`);

            setTimeout(() => {
                rmBusy = false;
                ringElement.style.transition = "";
                ringElement.style.opacity = "";
            }, 220);
        }, 160);
    };

    /* ---------- Sparkles ---------- */
    const spawn = (e, dt) => {
        spawnAcc += 70 * Math.pow(e, 1.5) * dt;
        while (spawnAcc >= 1 && parts.length < 140) {
            spawnAcc--;
            parts.push({
                a: Math.random() * 6.283,
                r: 140 + Math.random() * 25,
                va: dir * (1.2 + 3.5 * e) * (0.5 + Math.random() * 0.5),
                vr: -(25 + 90 * e) * (0.6 + Math.random() * 0.4),
                age: 0, life: 0.8 + Math.random() * 0.7,
                s: 0.8 + Math.random() * 1.8
            });
        }
    };

    const drawParts = dt => {
        ctx.clearRect(0, 0, SIZE, SIZE);
        for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.age += dt;
            p.a += p.va * dt;
            p.r += p.vr * dt;
            if (p.age > p.life || p.r < 4) {
                parts.splice(i, 1);
                continue;
            }
            const x = SIZE / 2 + Math.cos(p.a) * p.r;
            const y = SIZE / 2 + Math.sin(p.a) * p.r;
            ctx.globalAlpha = Math.sin(Math.PI * p.age / p.life);
            ctx.fillStyle = Math.random() < 0.15 ? "#F4F1FF" : "#B9A6FF";
            ctx.beginPath();
            ctx.moveTo(x, y - p.s * 2);
            ctx.lineTo(x + p.s * 0.5, y);
            ctx.lineTo(x, y + p.s * 2);
            ctx.lineTo(x - p.s * 0.5, y);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(x - p.s * 2, y);
            ctx.lineTo(x, y + p.s * 0.5);
            ctx.lineTo(x + p.s * 2, y);
            ctx.lineTo(x, y - p.s * 0.5);
            ctx.closePath();
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    };

    /* ---------- Render ---------- */
    const render = (dt, now) => {
        const e = E;
        const wild = smooth(0.55, 1, e);
        const vel = (pos - lastPos) / Math.max(dt, 1e-3);
        lastPos = pos;
        const base = Math.round(pos);
        const blur = 2.4 * smooth(0.35, 1, e);
        const streak = 7 * smooth(0.2, 1, e);
        const p = 0.85 * smooth(0.3, 0.95, e);

        els.forEach((el, i) => {
            const s = base + i - 3;
            const off = s - pos;
            const a = Math.abs(off);
            const nm = artistName(artistIndexAt(s));

            if (el.slot !== s) {
                el.slot = s; el.base = nm; el.dec = null; el.next = 0;
            } else if (el.base !== nm) {
                el.base = nm; el.dec = now;     // resolve to real neighbour
            }

            const y = P.RING_RADIUS
                * Math.sin(clamp(off * 0.5, -1.55, 1.55));
            el.style.transform =
                `translateY(${y}px) scale(${table(SCALES, a)})`;
            el.style.opacity =
                lerp(table(OPAC, a), table(OPAC_WILD, a), wild);
            el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "";
            el.style.textShadow = streak > 0.2
                ? `0 ${streak}px ${streak}px rgba(185,166,255,.45),`
                + `0 ${-streak}px ${streak}px rgba(185,166,255,.45)`
                : "";

            let txt = nm;
            if (el.dec !== null) {
                const t = (now - el.dec) / P.DECODE_MS;
                if (t >= 1) el.dec = null; else txt = decode(nm, t);
            } else if (p > 0.01) {
                if (now > el.next) {
                    el.scr = scramble(nm, p);
                    el.next = now + lerp(90, 40, e);
                }
                txt = el.scr;
            }
            if (el.textContent !== txt) el.textContent = txt;
        });

        ballElement.style.setProperty("--rev-glow-r", (12 + 48 * e) + "px");
        ballElement.style.setProperty("--rev-glow-a", (0.25 + 0.5 * e).toFixed(3));

        swirlA += vel * 14 * dt;
        swirl.style.transform = `rotate(${swirlA}deg)`;
        swirl.style.opacity = 0.55 * smooth(0.25, 0.8, e);

        mistA += (4 + 40 * e) * dt;
        mist.style.opacity = 0.15 + 0.4 * e;
        mist.style.transform = `rotate(${mistA}deg) scale(${1 + 0.08 * e})`;

        band.style.opacity = state === "idle" ? "" : 1 - 0.5 * wild;

        const j = wild * 1.6;                     // ±0.8 px shake
        ballElement.style.transform =
            `translate(${(Math.random() - .5) * j}px,${(Math.random() - .5) * j}px)`
            + ` scale(${1 + 0.03 * kick}) rotate(${dir * 3 * kick}deg)`;

        spawn(e, dt);
        drawParts(dt);
    };

    const activeNow = now =>
        state !== "idle" || parts.length > 0 || now < linger;

    const loop = now => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        step(dt, now);
        render(dt, now);

        if (activeNow(now)) {
            raf = requestAnimationFrame(loop);
        } else {
            raf = 0;
            layer.classList.remove("on");
            band.classList.remove("flash");
            ballElement.classList.remove("rev-active");
            ballElement.style.transform = "";
            ballElement.style.removeProperty("--rev-glow-r");
            ballElement.style.removeProperty("--rev-glow-a");
        }
    };

    const wake = () => {
        if (raf) return;
        layer.classList.add("on");
        ballElement.classList.add("rev-active");
        last = performance.now();
        raf = requestAnimationFrame(loop);
    };

    /* ---------- Public inputs ---------- */
    const isBusy = () => state !== "idle" || rmBusy;

    const impulse = (raw, d = 1) => {
        if (mq.matches) {
            reducedShuffle();
            return;
        }

        if (state === "idle") {
            if (rmBusy) return;
            snapshot();
            if (artists.length < 2 || landingCandidates().length === 0) {
                wobble();
                return;
            }
            pos = 0;
            centeredSlot = 0;
            startShuffle(d);
        } else if (state === "landing" || state === "settling") {
            state = "spinning";
        }

        landingSlot = null;                      // new energy re-opens the draw
        E = Math.min(1, E + raw * Math.pow(1 - clamp(E, 0, 1), P.REV_LIMIT));
        kick = 1;
        wake();
    };

    let lastKey = 0;

    /** @returns true if the key was consumed */
    const handleKey = ev => {
        if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
            ev.preventDefault();
            const now = performance.now();
            if (ev.repeat && now - lastKey < P.KEY_REPEAT_MS) return true;
            lastKey = now;
            impulse(
                ev.repeat ? P.KEY_REPEAT_IMPULSE : P.KEY_IMPULSE,
                ev.key === "ArrowRight" ? 1 : -1
            );
            return true;
        }

        if (ev.key === "Escape" && state === "spinning") {
            E = Math.min(E, P.COMMIT_AT - 0.001);
            return true;
        }

        return false;
    };

    /* ---------- Swipe input ---------- */
    let tr = null;
    const blockOrbClicks = createClickBlocker(ballElement);

    ballElement.addEventListener("pointerdown", ev => {
        if (!ev.isPrimary || ev.button !== 0) return;
        tr = {
            id: ev.pointerId,
            startX: ev.clientX, startY: ev.clientY,
            refX: ev.clientX, refY: ev.clientY,
            dir: 0, captured: false, fired: false,
            samples: [{t: ev.timeStamp, x: ev.clientX}]
        };
    });

    ballElement.addEventListener("pointermove", ev => {
        if (!tr || ev.pointerId !== tr.id) return;

        const x = ev.clientX, y = ev.clientY, now = ev.timeStamp;

        tr.samples.push({t: now, x});
        while (
            tr.samples.length > 2 &&
            now - tr.samples[1].t >= P.SWIPE_SAMPLE_MS
        ) {
            tr.samples.shift();
        }

        if (
            !tr.captured &&
            Math.abs(x - tr.startX) > 12 &&
            Math.abs(x - tr.startX) > Math.abs(y - tr.startY)
        ) {
            tr.captured = true;
            ballElement.setPointerCapture(ev.pointerId);
            onDragStart();
        }

        let dx = x - tr.refX;

        if (tr.dir !== 0 && dx * tr.dir > 0) {   // still travelling on
            tr.refX = x;
            tr.refY = y;
            return;
        }

        const dy = y - tr.refY;
        dx = x - tr.refX;

        if (
            Math.abs(dx) < P.SWIPE_MIN_PX ||
            Math.abs(dx) < P.SWIPE_AXIS_RATIO * Math.abs(dy)
        ) {
            return;
        }

        const s0 = tr.samples[0];
        const vx = (x - s0.x) / Math.max(1, now - s0.t);

        if (
            Math.abs(vx) < P.SWIPE_MIN_SPEED ||
            Math.sign(vx) !== Math.sign(dx)
        ) {
            return;
        }

        const raw = clamp(
            P.SWIPE_BASE_IMPULSE
            + P.SWIPE_SPEED_GAIN * (Math.abs(vx) - P.SWIPE_MIN_SPEED),
            P.SWIPE_BASE_IMPULSE,
            P.SWIPE_MAX_IMPULSE
        );

        tr.dir = Math.sign(dx);
        tr.refX = x;
        tr.refY = y;
        tr.fired = true;
        impulse(raw, tr.dir);
    });

    const endPointer = ev => {
        if (!tr || ev.pointerId !== tr.id) return;
        if (ballElement.hasPointerCapture(ev.pointerId)) {
            ballElement.releasePointerCapture(ev.pointerId);
        }
        if (tr.captured || tr.fired) {
            blockOrbClicks();
        }
        tr = null;
    };

    ballElement.addEventListener("pointerup", endPointer);
    ballElement.addEventListener("pointercancel", endPointer);

    return {isBusy, handleKey};
};
