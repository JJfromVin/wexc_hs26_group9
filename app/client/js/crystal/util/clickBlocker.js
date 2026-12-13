export { createClickBlocker }

/**
 * Blocks pointer clicks on the element and everything inside it, for a short time
 * after the returned function is called. Used for the stray click a browser may fire
 * when a drag or swipe ends.
 * Keyboard clicks (detail 0) and clicks from code (element.click(), not trusted) always pass.
 * @param { HTMLElement } element
 * @param { number }      ms - how long clicks stay blocked
 * @return { () => void } call it to start blocking
 */
const createClickBlocker = (element, ms = 250) => {
    let blockedUntil = 0;

    element.addEventListener("click", event => {
        const fromPointer = event.isTrusted && event.detail !== 0;
        if (fromPointer && performance.now() < blockedUntil) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, {capture: true});    // capture: runs before the click reaches the element inside

    return () => blockedUntil = performance.now() + ms;
};
