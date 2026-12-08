export { registerSwipeShuffle, registerDwellSelect }

const SWIPE_EVENT = "swipeshuffle";

/**
 * Shuffle the options of a select when the user does a quick horizontal swipe (left or right).
 * The current selection is kept.
 * @param { HTMLSelectElement } selectEl
 */
const registerSwipeShuffle = (selectEl, { minDx = 80, maxMs = 300 } = {}) => {
    let start = null;

    selectEl.addEventListener("pointerdown", evt => {
        start = {
            x: evt.clientX,
            y: evt.clientY,
            time: performance.now(),
            selection: [...selectEl.options].map(option => [option, option.selected])
        };
    });

    selectEl.addEventListener("pointerup", evt => {
        if (!start) return;
        const dx = evt.clientX - start.x;
        const dy = evt.clientY - start.y;
        const dt = performance.now() - start.time;
        const { selection } = start;
        start = null;

        const isSwipe = Math.abs(dx) >= minDx && Math.abs(dy) < Math.abs(dx) / 2 && dt <= maxMs;
        if (!isSwipe) return;

        // undo any toggling that the press/release itself might have caused
        selection.forEach(([option, selected]) => option.selected = selected);

        // Fisher-Yates; moving the nodes keeps their selected state
        const options = [...selectEl.options];
        for (let i = options.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [options[i], options[j]] = [options[j], options[i]];
        }
        selectEl.append(...options);

        // the release must not count as a click on an option
        const swallowClick = e => { e.preventDefault(); e.stopPropagation(); };
        selectEl.addEventListener("click", swallowClick, { capture: true, once: true });
        setTimeout(() => selectEl.removeEventListener("click", swallowClick, { capture: true }), 0);

        selectEl.dispatchEvent(new CustomEvent(SWIPE_EVENT));

        selectEl.classList.remove("shuffled");
        void selectEl.offsetWidth; // restart the animation
        selectEl.classList.add("shuffled");
    });

    selectEl.addEventListener("pointercancel", () => start = null);
    selectEl.addEventListener("animationend", evt => {
        if (evt.target === selectEl || evt.target.parentElement === selectEl) {
            selectEl.classList.remove("shuffled");
        }
    });
};

/**
 * Select an option by dwelling on it (hover or focus) for `delay` ms, or by pressing Space/Enter.
 * Multi mode toggles the option, single mode selects it.
 * @param { HTMLSelectElement } selectEl
 */
const registerDwellSelect = (selectEl, { delay = 500 } = {}) => {
    let timer       = null;
    let dwellOption = null;
    let lastOption  = null; // last hovered or focused option, target for Space/Enter
    let firedOn     = null; // option the dwell already fired on; must be left before it fires again

    const optionOf = target => target?.closest?.("option");

    const pick = option => {
        if (!option || option.disabled) return;
        if (selectEl.multiple) {
            option.selected = !option.selected;
        } else {
            option.selected = true;
        }
        selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    };

    const cancel = () => {
        clearTimeout(timer);
        timer = null;
        dwellOption?.classList.remove("dwelling");
        dwellOption = null;
    };

    const startDwell = option => {
        if (!option || option === dwellOption || option === firedOn) return;
        cancel();
        dwellOption = option;
        lastOption  = option;
        option.classList.add("dwelling");
        timer = setTimeout(() => {
            firedOn = option;
            cancel();
            pick(option);
        }, delay);
    };

    const leave = (option, related) => {
        if (!option || optionOf(related) === option) return; // still inside the same option
        if (option === firedOn) firedOn = null;
        if (option === dwellOption) cancel();
    };

    selectEl.addEventListener("pointerover", evt => startDwell(optionOf(evt.target)));
    selectEl.addEventListener("pointerout",  evt => leave(optionOf(evt.target), evt.relatedTarget));
    selectEl.addEventListener("pointerdown", cancel);
    selectEl.addEventListener(SWIPE_EVENT,   cancel);

    selectEl.addEventListener("focusin",  evt => startDwell(optionOf(evt.target)));
    selectEl.addEventListener("focusout", evt => leave(optionOf(evt.target), evt.relatedTarget));

    selectEl.addEventListener("keydown", evt => {
        if (evt.key !== " " && evt.key !== "Enter") return;
        evt.preventDefault();
        cancel();
        const active = optionOf(document.activeElement);
        const option = active && selectEl.contains(active) ? active : lastOption;
        firedOn = option; // no dwell re-fire right after the key press
        pick(option);
    });
};
