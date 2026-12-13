import {artworkToCard} from "../ball/artworkToCard.js";

export {createCreditPanel};

// \n starts "Remove" on its own line (the hint keeps line breaks, see .credit-hint in artist-library.css)
const CREDIT_HINT = "Credit: draw a card and press Credit, or drag it onto the ball.\n" +
                    "Remove: pick an artwork around the ball and press Remove credit, or drag it here.";

/**
 * Crediting in BOND mode. The gallery lists every artwork that no artist is credited for.
 * - Credit: draw a card and press "Credit to …", or drag the card onto the ball.
 *   The artist in the middle of the ball gets the credit.
 * - Remove credit: pick an artwork floating around the ball and press "Remove credit",
 *   or drag it into the gallery.
 * Only one pick is active at a time: a gallery card OR a floating artwork. Picking one clears the other.
 * @param { Object } options
 * @param { Object } options.library          - the gallery, see artistLibrary.js
 * @param { Object } options.creditController - reads and writes the credits
 * @param { Object } options.artworkOrbit     - the floating artworks, to mark the picked one
 * @param { () => Object | undefined } options.getCenteredArtist
 * @param { () => Set<string> }        options.getSelectedArtistIds - the artists shown around the ball
 * @param { (id: string) => string | undefined } options.getArtistName
 * @param { () => boolean } options.isActive        - true in BOND mode
 * @param { () => void }    options.onCreditsChanged - after a credit was added or removed
 */
const createCreditPanel = ({
    library, creditController, artworkOrbit,
    getCenteredArtist, getSelectedArtistIds, getArtistName, isActive, onCreditsChanged
}) => {
    const creditButton = document.createElement("button");
    creditButton.type      = "button";
    creditButton.className = "credit-button";

    const uncreditButton = document.createElement("button");
    uncreditButton.type      = "button";
    uncreditButton.className = "credit-button";

    const creditHint = document.createElement("p");
    creditHint.className = "credit-hint";

    let drawnWork          = null;  // gallery card picked for crediting
    let pickedCreditedWork = null;  // floating artwork picked for removing its credit
    let galleryRequestId   = 0;

    const updateButtons = () => {
        const artist = getCenteredArtist();
        creditButton.textContent   = artist ? `Credit to ${artist.displayedAs}` : "Credit to an artist";
        creditButton.disabled      = !drawnWork || !artist;
        uncreditButton.textContent = pickedCreditedWork
            ? `Remove credit: ${pickedCreditedWork.title}`
            : "Remove credit";
        uncreditButton.disabled    = !pickedCreditedWork;
        // One button at a time: "Remove credit" while a floating artwork is picked, otherwise "Credit to …".
        uncreditButton.hidden = !pickedCreditedWork;
        creditButton.hidden   = Boolean(pickedCreditedWork);
    };

    const clearOrbitPick = () => {
        pickedCreditedWork = null;
        artworkOrbit.setPicked(null);
    };

    const clearGalleryPick = () => {
        drawnWork = null;
        library.clearDrawn();
    };

    /** Clicking a floating artwork picks it, clicking it again unpicks it. */
    const pickCreditedWork = work => {
        const picking = pickedCreditedWork?.id !== work.id;
        clearOrbitPick();
        if (picking) {
            clearGalleryPick();
            pickedCreditedWork = work;
            artworkOrbit.setPicked(work.id);
        }
        updateButtons();
        library.announce(picking
            ? `${work.title} picked. Press Remove credit to remove it from the artist.`
            : `${work.title} unpicked.`);
    };

    /** The orbit was redrawn: the picked floating artwork is gone. */
    const forgetOrbitPick = () => {
        pickedCreditedWork = null;
        updateButtons();
    };

    /** Lists the uncredited artworks in the gallery, with the buttons and the hint above. */
    const show = async () => {
        const requestId = ++galleryRequestId;
        drawnWork = null;

        try {
            const uncredited = await creditController.uncreditedArtworks();
            if (requestId !== galleryRequestId) return;   // a newer show() or hide() came meanwhile

            library.showDeck({
                name:         "Uncredited artworks",
                description:  "not credited to any artist yet",
                emptyMessage: "Every artwork is credited to an artist.",
                cardHint:     "To credit it, drag it onto the crystal ball. " +
                              "The artist in the middle of the ball gets the credit.",
                works:        uncredited.map(artworkToCard)
            });
            creditHint.textContent = CREDIT_HINT;
            // Only insert once, so a focused credit button keeps its focus.
            if (!library.actions.contains(creditButton)) {
                library.actions.replaceChildren(creditButton, uncreditButton, creditHint);
            }
            updateButtons();
        } catch (error) {
            if (requestId !== galleryRequestId) return;
            console.error("Uncredited artworks could not be loaded:", error);
            library.actions.replaceChildren();
            library.showDeck({
                name:         "Uncredited artworks",
                works:        [],
                emptyMessage: "Uncredited artworks could not be loaded."
            });
        }
    };

    /** Removes the buttons; a show() still loading is ignored. */
    const hide = () => {
        ++galleryRequestId;
        drawnWork = null;
        library.actions.replaceChildren();
    };

    const showResult = message => {
        creditHint.textContent = message;
        library.announce(message);
    };

    /** Credits the artwork to the artist in the middle of the ball. */
    const credit = async workId => {
        const artist = getCenteredArtist();
        if (!artist) {
            library.announce("Choose an artist in the crystal ball first.");
            return false;
        }

        try {
            const {artwork, credited} = await creditController.credit(workId, artist.id);
            if (!artwork) return false;

            if (!credited) {
                await show();
                library.announce(`${artwork.displayedAs} is already credited.`);
                return false;
            }

            await show();
            onCreditsChanged();
            showResult(`${artwork.displayedAs} was credited to ${artist.displayedAs}.`);
            return true;
        } catch (error) {
            console.error("Artwork could not be credited:", error);
            library.announce("The artwork could not be credited.");
            return false;
        }
    };

    /** Removes the credit between the artwork and the artist(s) shown around the ball. */
    const uncredit = async workId => {
        const artistIds = new Set(getSelectedArtistIds());
        if (artistIds.size === 0) return false;

        try {
            const {artwork, removedArtistIds, stillCredited} = await creditController.uncredit(workId, artistIds);
            if (removedArtistIds.length === 0) return false;

            const names = removedArtistIds.map(getArtistName).filter(Boolean).join(", ");

            pickedCreditedWork = null;
            await show();
            onCreditsChanged();
            showResult(`${artwork.displayedAs} is no longer credited to ${names || "this artist"}.` +
                       (stillCredited ? " It is still credited to another artist." : ""));
            return true;
        } catch (error) {
            console.error("Credit could not be removed:", error);
            library.announce("The credit could not be removed.");
            return false;
        }
    };

    // Moves the focus into the gallery after the buttons did their work.
    const focusInGallery = card => {
        const heading = library.element.querySelector("h2");
        heading.tabIndex = -1;
        (card ?? heading).focus({preventScroll: true});
    };

    uncreditButton.onclick = async () => {
        if (!pickedCreditedWork) return;
        const id = String(pickedCreditedWork.id);
        await uncredit(id);
        // the artwork's card is now in the uncredited list, if no other artist keeps a credit
        focusInGallery([...library.element.querySelectorAll(".tarot-card")]
            .find(candidate => candidate.dataset.workId === id));
    };

    creditButton.onclick = async () => {
        if (!drawnWork) return;
        await credit(drawnWork.id);
        // the credited card is gone and the button is disabled
        focusInGallery(library.element.querySelector(".tarot-card[draggable=true]"));
    };

    // Drawing (clicking / Enter on) a gallery card picks it for the credit button.
    library.element.addEventListener("artworkselect", event => {
        if (!isActive()) return;
        clearOrbitPick();
        drawnWork = event.detail.work;
        updateButtons();
    });

    return {show, hide, credit, uncredit, pickCreditedWork, forgetOrbitPick, updateButtons};
};
