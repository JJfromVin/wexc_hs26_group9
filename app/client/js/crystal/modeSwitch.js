import {createClickBlocker} from "./clickBlocker.js";

export { createModeSwitch }

const SWIPE_START_THRESHOLD_PX = 8;   // sideways movement before the pointer counts as swiping
const SWIPE_PX_TO_SWITCH_MODE  = 30;  // swipe length that switches the mode

/**
 * The BOND/DREAM switch on the stand of the crystal ball.
 * Click a button, or swipe sideways: right → DREAM ("multi"), left → BOND ("single").
 * @param { HTMLElement } modeRing - the .selection-mode element with the [data-mode] buttons
 * @param { (mode: "single" | "multi") => void } onModeChange - called after a button was chosen
 */
const createModeSwitch = (modeRing, onModeChange) => {
    const modeButtons = modeRing.querySelectorAll("[data-mode]");
    const blockClicks = createClickBlocker(modeRing);
    let dragStart     = null;

    modeButtons.forEach(button => {
        button.onclick = () => {
            const mode = button.dataset.mode;
            modeButtons.forEach(modeButton =>
                modeButton.setAttribute("aria-pressed", String(modeButton.dataset.mode === mode)));
            onModeChange(mode);
        };
    });

    modeRing.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0) return;
        dragStart = {pointerId: event.pointerId, x: event.clientX, y: event.clientY};
    });

    modeRing.addEventListener("pointermove", event => {
        if (!dragStart || event.pointerId !== dragStart.pointerId) return;

        const dx = event.clientX - dragStart.x;
        const dy = event.clientY - dragStart.y;

        if (!modeRing.classList.contains("is-dragging") &&
            Math.abs(dx) > SWIPE_START_THRESHOLD_PX &&
            Math.abs(dx) > Math.abs(dy)) {
            modeRing.classList.add("is-dragging");
            modeRing.setPointerCapture(event.pointerId);   // keep getting moves outside the stand
        }
    });

    const finishDrag = event => {
        if (!dragStart || event.pointerId !== dragStart.pointerId) return;

        const dx          = event.clientX - dragStart.x;
        const wasDragging = modeRing.classList.contains("is-dragging");

        dragStart = null;
        modeRing.classList.remove("is-dragging");
        if (modeRing.hasPointerCapture(event.pointerId)) {
            modeRing.releasePointerCapture(event.pointerId);
        }

        if (!wasDragging) return;
        blockClicks();

        if (event.type === "pointerup" && Math.abs(dx) >= SWIPE_PX_TO_SWITCH_MODE) {
            const targetMode   = dx > 0 ? "multi" : "single";
            const targetButton = modeRing.querySelector(`[data-mode="${targetMode}"]`);
            if (targetButton.getAttribute("aria-pressed") !== "true") {
                targetButton.click();
            }
        }
    };

    modeRing.addEventListener("pointerup",     finishDrag);
    modeRing.addEventListener("pointercancel", finishDrag);
    modeRing.addEventListener("pointerleave",  () => {
        if (!modeRing.classList.contains("is-dragging")) dragStart = null;
    });
};
