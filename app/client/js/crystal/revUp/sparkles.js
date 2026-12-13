export {createSparkles};

const SPARKLES_PER_SECOND  = 70;     // spawned at energy 1, fewer when slower
const MAX_SPARKLES         = 140;    // never more at the same time
const BURST_SPARKLE_COUNT  = 18;     // the burst when the ring lands
const SPARKLE_COLOR        = "#B9A6FF";
const HIGHLIGHT_COLOR      = "#F4F1FF";
const HIGHLIGHT_CHANCE     = 0.15;   // share of sparkles drawn in the highlight colour (each frame anew: flicker)

/**
 * Little stars on a canvas around the middle of the crystal ball.
 * While the ring spins they swirl inwards from the edge, more and faster with more energy.
 * When it lands, a burst flies outwards from the middle.
 * Positions are in the coordinate system of the effect layer: 0 .. layerSize, the middle is layerSize / 2.
 * @param { CanvasRenderingContext2D } ctx
 * @param { number } layerSize
 */
const createSparkles = (ctx, layerSize) => {
    const sparkles = [];
    let sparklesDue = 0;     // fractions of a sparkle add up from frame to frame

    // a burst from the middle outwards
    const burst = () => {
        for (let i = 0; i < BURST_SPARKLE_COUNT; i++) {
            sparkles.push({
                angle: Math.random() * 2 * Math.PI, radius: 8, angularSpeed: 0,
                radialSpeed: 90 + Math.random() * 90, age: 0,
                life: 0.55 + Math.random() * 0.3, size: 1 + Math.random() * 1.6
            });
        }
    };

    // new sparkles at the edge, swirling inwards in the spin direction (1 or -1)
    const spawn = (energy, direction, dt) => {
        sparklesDue += SPARKLES_PER_SECOND * Math.pow(energy, 1.5) * dt;
        while (sparklesDue >= 1 && sparkles.length < MAX_SPARKLES) {
            sparklesDue--;
            sparkles.push({
                angle: Math.random() * 2 * Math.PI,
                radius: 140 + Math.random() * 25,
                angularSpeed: direction * (1.2 + 3.5 * energy) * (0.5 + Math.random() * 0.5),
                radialSpeed: -(25 + 90 * energy) * (0.6 + Math.random() * 0.4),
                age: 0, life: 0.8 + Math.random() * 0.7,
                size: 0.8 + Math.random() * 1.8
            });
        }
    };

    // moves every sparkle on, removes the old ones, and draws the rest
    // each sparkle is a four-pointed star: a tall and a wide diamond
    const draw = dt => {
        ctx.clearRect(0, 0, layerSize, layerSize);
        for (let i = sparkles.length - 1; i >= 0; i--) {
            const sparkle = sparkles[i];
            sparkle.age += dt;
            sparkle.angle += sparkle.angularSpeed * dt;
            sparkle.radius += sparkle.radialSpeed * dt;
            if (sparkle.age > sparkle.life || sparkle.radius < 4) {
                sparkles.splice(i, 1);
                continue;
            }
            const x = layerSize / 2 + Math.cos(sparkle.angle) * sparkle.radius;
            const y = layerSize / 2 + Math.sin(sparkle.angle) * sparkle.radius;
            ctx.globalAlpha = Math.sin(Math.PI * sparkle.age / sparkle.life);   // fade in, then out
            ctx.fillStyle = Math.random() < HIGHLIGHT_CHANCE ? HIGHLIGHT_COLOR : SPARKLE_COLOR;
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

    const isEmpty = () => sparkles.length === 0;

    return {burst, spawn, draw, isEmpty};
};
