import {createClickBlocker} from "../util/clickBlocker.js";
import {BOND, DREAM} from "./modes.js";

export { createModeSwitch }

const SWIPE_START_THRESHOLD_PX = 8;   // sideways movement before the pointer counts as swiping
const SWIPE_PX_TO_SWITCH_MODE  = 30;  // swipe length that switches the mode

/**
 * The BOND/DREAM switch on the stand of the crystal ball.
 * Click a button, or swipe sideways: right → DREAM, left → BOND.
 * @param { HTMLElement } modeSwitchElement - the .mode-switch element with the [data-mode] buttons
 * @param { (mode: "bond" | "dream") => void } onModeChange - called after a button was chosen
 */
const createModeSwitch = (modeSwitchElement, onModeChange) => {
    const modeButtons = modeSwitchElement.querySelectorAll("[data-mode]");
    const blockClicks = createClickBlocker(modeSwitchElement);
    let dragStart     = null;

    modeButtons.forEach(button => {
        button.onclick = () => {
            const mode = button.dataset.mode;
            modeButtons.forEach(modeButton =>
                modeButton.setAttribute("aria-pressed", String(modeButton.dataset.mode === mode)));
            onModeChange(mode);
        };
    });

    modeSwitchElement.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0) return;
        dragStart = {pointerId: event.pointerId, x: event.clientX, y: event.clientY};
    });

    modeSwitchElement.addEventListener("pointermove", event => {
        if (!dragStart || event.pointerId !== dragStart.pointerId) return;

        const dx = event.clientX - dragStart.x;
        const dy = event.clientY - dragStart.y;

        if (!modeSwitchElement.classList.contains("is-dragging") &&
            Math.abs(dx) > SWIPE_START_THRESHOLD_PX &&
            Math.abs(dx) > Math.abs(dy)) {
            modeSwitchElement.classList.add("is-dragging");
            modeSwitchElement.setPointerCapture(event.pointerId);   // keep getting moves outside the stand
        }
    });

    const finishDrag = event => {
        if (!dragStart || event.pointerId !== dragStart.pointerId) return;

        const dx          = event.clientX - dragStart.x;
        const wasDragging = modeSwitchElement.classList.contains("is-dragging");

        dragStart = null;
        modeSwitchElement.classList.remove("is-dragging");
        if (modeSwitchElement.hasPointerCapture(event.pointerId)) {
            modeSwitchElement.releasePointerCapture(event.pointerId);
        }

        if (!wasDragging) return;
        blockClicks();

        if (event.type === "pointerup" && Math.abs(dx) >= SWIPE_PX_TO_SWITCH_MODE) {
            const targetMode   = dx > 0 ? DREAM : BOND;
            const targetButton = modeSwitchElement.querySelector(`[data-mode="${targetMode}"]`);
            if (targetButton.getAttribute("aria-pressed") !== "true") {
                targetButton.click();
            }
        }
    };

    modeSwitchElement.addEventListener("pointerup",     finishDrag);
    modeSwitchElement.addEventListener("pointercancel", finishDrag);
    modeSwitchElement.addEventListener("pointerleave",  () => {
        if (!modeSwitchElement.classList.contains("is-dragging")) dragStart = null;
    });
};
