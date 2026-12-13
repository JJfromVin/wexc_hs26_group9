export { createArtistRing }

const VISIBLE_ARTIST_NAMES      = 5;    // the centred name and two on each side
const HOLD_TO_SELECT_MS         = 500;  // hold the centred name this long to (de)select it
const WHEEL_PX_PER_RING_STEP    = 40;   // scroll this far to move the ring by one name
const WHEEL_GESTURE_GAP_MS      = 200;  // a longer pause between wheel events starts counting anew
const MIN_MS_BETWEEN_RING_STEPS = 120;  // fast scrolling moves the ring at most once per this time

/**
 * The artist names inside the crystal ball: the centred one and its neighbours.
 * Browse with the mouse wheel or ArrowUp/ArrowDown, click a name to centre it.
 * Clicking anywhere else in the ball gives the ring the keyboard focus, so the keys work right away.
 * Hold the centred name, or press Enter/Space on the ring, to (de)select it.
 * The ring only shows artists and reports what the user wants; selecting is up to the caller.
 * @param { HTMLElement } ringEl - the .artist-ring list
 * @param { HTMLElement } orb    - the ball, it receives the wheel and the clicks that focus the ring
 * @param { Object } options
 * @param { () => Array<Object> } options.getArtists   - all artists, in ring order
 * @param { (id: string) => boolean } options.isSelected
 * @param { () => boolean } options.isLoading
 * @param { () => boolean } options.isBusy             - true while the rev-up shuffle runs: no input then
 * @param { (event: KeyboardEvent) => boolean } options.interceptKey - sees each key first, true if it used it
 * @param { (artist: Object) => void } options.onToggle - hold or Enter/Space on the centred artist
 * @param { () => void } options.onRender              - after every render
 */
const createArtistRing = (ringEl, orb, {
    getArtists, isSelected, isLoading, isBusy, interceptKey, onToggle, onRender
}) => {
    let centeredId = null;
    let holdTimer  = null;

    const cancelHold = () => {
        clearTimeout(holdTimer);
        holdTimer = null;
        ringEl.querySelectorAll(".dwelling").forEach(button => button.classList.remove("dwelling"));
    };

    const render = () => {
        const activeElement   = document.activeElement;
        const focusedButtonId = ringEl.contains(activeElement) ? activeElement.dataset.artistId : undefined;
        const artistList      = getArtists();

        ringEl.replaceChildren();

        if (artistList.length === 0) {
            const message = document.createElement("li");
            message.className   = "placeholder";
            message.textContent = isLoading() ? "Loading artists …" : "No artists available.";
            ringEl.append(message);

            if (focusedButtonId !== undefined) ringEl.focus({preventScroll: true});
            onRender();
            return;
        }

        let centerIndex = artistList.findIndex(artist => artist.id === centeredId);
        if (centerIndex < 0) {
            centerIndex = 0;
            centeredId  = artistList[0].id;
        }

        const visibleCount = Math.min(VISIBLE_ARTIST_NAMES, artistList.length);
        const middle       = Math.floor(visibleCount / 2);

        // walk around the circle: the list wraps, so the last artist sits above the first
        const visibleArtists = Array.from({length: visibleCount}, (_, position) => {
            const offset = position - middle;
            const index  = (centerIndex + offset + artistList.length) % artistList.length;
            return {artist: artistList[index], distance: Math.abs(offset)};
        });

        visibleArtists.forEach(({artist, distance}) => {
            const item = document.createElement("li");
            item.className = "artist-item";
            item.classList.add(distance === 0 ? "focused" : distance === 1 ? "adjacent" : "distant");

            const button = document.createElement("button");
            button.type              = "button";
            button.textContent       = artist.displayedAs;
            button.dataset.artistId  = String(artist.id);
            button.setAttribute("aria-pressed", String(isSelected(artist.id)));

            button.onpointerdown = event => {
                if (!event.isPrimary || event.button !== 0) return;
                if (isBusy()) return;

                cancelHold();

                if (artist.id !== centeredId) {
                    centerOn(artist.id);
                    return;
                }

                button.classList.add("dwelling");
                holdTimer = setTimeout(() => {
                    holdTimer = null;
                    onToggle(artist);
                }, HOLD_TO_SELECT_MS);
            };

            // short clicks never (de)select; only holding does
            button.onpointerup = button.onpointerleave = button.onpointercancel = cancelHold;

            item.append(button);
            ringEl.append(item);
        });

        // the buttons were replaced: give the focus back to the same artist
        if (focusedButtonId !== undefined) {
            const replacement = [...ringEl.querySelectorAll("button")]
                .find(button => button.dataset.artistId === focusedButtonId);
            (replacement ?? ringEl).focus({preventScroll: true});
        }

        onRender();
    };

    const centerOn = id => {
        centeredId = id;
        ringEl.dataset.dir = "";
        render();
    };

    const moveCenter = direction => {
        const artistList = getArtists();
        if (artistList.length < 2) return;

        const currentIndex = Math.max(0, artistList.findIndex(artist => artist.id === centeredId));
        const nextIndex    = (currentIndex + direction + artistList.length) % artistList.length;

        centeredId = artistList[nextIndex].id;
        ringEl.dataset.dir = direction > 0 ? "down" : "up";   // CSS slides the names in that direction
        render();
    };

    // Mouse wheel: add up small wheel steps (touchpads) until they make one ring step.
    let accumulatedDelta  = 0;
    let previousWheelTime = 0;
    let previousMoveTime  = -Infinity;

    orb.addEventListener("wheel", event => {
        if (event.ctrlKey ||                                    // ctrl + wheel is browser zoom
            Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
            event.deltaY === 0 ||
            getArtists().length < 2) {
            return;
        }

        event.preventDefault();                                 // don't scroll the page
        if (isBusy()) return;

        const now   = performance.now();
        const unit  = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? orb.clientHeight : 1; // lines, pages, px
        const delta = event.deltaY * unit;

        if (now - previousWheelTime > WHEEL_GESTURE_GAP_MS || Math.sign(delta) !== Math.sign(accumulatedDelta)) {
            accumulatedDelta = 0;
        }
        previousWheelTime = now;
        accumulatedDelta += delta;

        if (Math.abs(accumulatedDelta) >= WHEEL_PX_PER_RING_STEP && now - previousMoveTime >= MIN_MS_BETWEEN_RING_STEPS) {
            moveCenter(Math.sign(accumulatedDelta));
            accumulatedDelta = 0;
            previousMoveTime = now;
        }
    }, {passive: false});                                       // passive: false, so preventDefault works

    // On release (pointerup): the browser moves the focus when the button goes down, so focusing
    // on release is not undone by it. It also runs after a swipe over the ball.
    orb.addEventListener("pointerup", event => {
        if (ringEl.contains(document.activeElement)) return;      // a name or the ring has it already
        if (event.target.closest("button")) return;                 // a name: it takes the focus itself
        ringEl.focus({preventScroll: true});
    });

    ringEl.addEventListener("keydown", event => {
        if (interceptKey(event)) return;

        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (isBusy()) return;
            ringEl.focus({preventScroll: true});
            moveCenter(event.key === "ArrowDown" ? 1 : -1);
            return;
        }

        if (event.target === ringEl && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            if (isBusy()) return;
            const artist = getArtists().find(candidate => candidate.id === centeredId);
            if (artist) onToggle(artist);
        }
    });

    return {
        render,
        centerOn,
        cancelHold,
        getCenteredId: () => centeredId,
        setCenteredId: id => centeredId = id,
    };
};
