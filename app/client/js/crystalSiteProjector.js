import {createArtistLibrary} from "./artistLibrary.js";
import {SiteProjector} from "../../../framework/client/js/projector/siteProjector.js";
import {dom} from "../../../framework/client/js/util/dom.js";
import {ARTIST, ARTWORK, ARTIST_ARTWORK} from "./appTypes.js";
import {createRevUp} from "./crystalRevUp.js";
import {PSEUDO_URL} from "./Constants.js";

export const CrystalSiteProjector = siteController => {
    const originalProjector = SiteProjector(siteController);

    const projectBodyContent = () => {
        const content = originalProjector.projectBodyContent();
        const [header, main] = content;
        const library = createArtistLibrary();

        header.querySelector("h1").textContent = "Crystal ball";

        const [crystalSection] = dom(`
            <section class="crystal-selector" aria-label="Artist selection">
                <div class="orb-area">
                    <div class="orb-stage">
                        <div class="orb">
                            <ul class="item-ring"
                                tabindex="0"
                                aria-label="Artists: browse with the arrow keys, select with Enter">
                                <li class="placeholder">
                                    Loading artists …
                                </li>
                            </ul>
                        </div>
                    
                        <ul class="artwork-orbit"
                            aria-label="Artworks of the selected artist">
                        </ul>
                    </div>

                    <div class="stand">
                        <div class="stand-neck" aria-hidden="true"></div>

                        <div class="selection-mode"
                             role="group"
                             aria-label="Selection mode"
                             title="Drag sideways or click to switch">

                            <span class="mode-indicator"
                                  aria-hidden="true"></span>

                            <button type="button"
                                    data-mode="single"
                                    aria-pressed="true">
                                BOND
                            </button>

                            <button type="button"
                                    data-mode="multi"
                                    aria-pressed="false">
                                DREAM
                            </button>
                        </div>
                    </div>
                </div>
            </section>
        `);

        const orb = crystalSection.querySelector(".orb");
        const ring = crystalSection.querySelector(".item-ring");
        const modeRing = crystalSection.querySelector(".selection-mode");
        const modeButtons = modeRing.querySelectorAll("[data-mode]");

        const artists = new Map();
        const selectedIds = new Set();

        let selectedArtistId = null;

        let centeredArtistId = null;

        let selectionMode = "single";
        let loading = true;

        const artworkOrbit = crystalSection.querySelector(".artwork-orbit");

        let artworkRequestId = 0;
        const ARTWORK_DRAG_TYPE = 'application/x-crystal-artwork';
        let activeDraggedWork = null;
        let suppressArtworkClickUntil = 0;

        const clearArtworkDrag = () => {
            activeDraggedWork = null;
            library.element.classList.remove('can-drop', 'is-drop-over');
        };
        const acceptsArtwork = event => activeDraggedWork !== null &&
            [...(event.dataTransfer?.types ?? [])].includes(ARTWORK_DRAG_TYPE);

        library.element.addEventListener('dragenter', event => {
            if (!acceptsArtwork(event)) return;
            event.preventDefault();
            library.element.classList.add('is-drop-over');
        });
        library.element.addEventListener('dragover', event => {
            if (!acceptsArtwork(event)) return;
            event.preventDefault();
            // Must match the drag source's effectAllowed, or the drop is refused.
            event.dataTransfer.dropEffect = selectionMode === 'single' ? 'move' : 'copy';
            library.element.classList.add('is-drop-over');
        });
        library.element.addEventListener('dragleave', event => {
            if (!(event.relatedTarget instanceof Node) ||
                !library.element.contains(event.relatedTarget)) {
                library.element.classList.remove('is-drop-over');
            }
        });
        library.element.addEventListener('drop', event => {
            if (!acceptsArtwork(event)) return;
            event.preventDefault();
            const id = event.dataTransfer.getData(ARTWORK_DRAG_TYPE);
            if (id === String(activeDraggedWork.id)) {
                // Single mode: dropping a credited artwork into the uncredited list removes its credit.
                if (selectionMode === 'single') uncreditWork(id);
                else library.addWork(activeDraggedWork);
            }
            clearArtworkDrag();
        });

        // Return a collected tarot card to the crystal ball to remove it.
        const RETURN_DRAG_TYPE = 'application/x-crystal-gallery-return';
        const returnZone = crystalSection.querySelector('.orb-stage');
        let returningCard = null;

        const clearReturnDrag = () => {
            returningCard?.classList.remove('is-returning');
            returningCard = null;
            returnZone.classList.remove('can-return', 'is-return-over');
        };
        const acceptsReturn = event => returningCard !== null &&
            [...(event.dataTransfer?.types ?? [])].includes(RETURN_DRAG_TYPE);

        library.element.addEventListener('dragstart', event => {
            const card = event.target.closest('.tarot-card');
            if (!card || !event.dataTransfer) return;
            returningCard = card;
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData(RETURN_DRAG_TYPE, card.dataset.workId);
            card.classList.add('is-returning');
            // Single mode credits the card to the centred artist; multi mode removes it.
            const artist = centeredArtist();
            returnZone.dataset.dropLabel = selectionMode !== 'single'
                ? 'Drop here to remove from the gallery'
                : artist
                    ? `Drop here to credit to ${artist.displayedAs}`
                    : 'Choose an artist in the crystal ball first';
            returnZone.classList.add('can-return');
        });
        library.element.addEventListener('dragend', () => {
            library.element.dataset.suppressClickUntil = String(performance.now() + 250);
            clearReturnDrag();
        });
        returnZone.addEventListener('dragenter', event => {
            if (!acceptsReturn(event)) return;
            event.preventDefault();
            returnZone.classList.add('is-return-over');
        });
        returnZone.addEventListener('dragover', event => {
            if (!acceptsReturn(event)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            returnZone.classList.add('is-return-over');
        });
        returnZone.addEventListener('dragleave', event => {
            if (!(event.relatedTarget instanceof Node) || !returnZone.contains(event.relatedTarget)) {
                returnZone.classList.remove('is-return-over');
            }
        });
        returnZone.addEventListener('drop', event => {
            if (!acceptsReturn(event)) return;
            event.preventDefault();
            const id = event.dataTransfer.getData(RETURN_DRAG_TYPE);
            if (id === returningCard.dataset.workId) {
                if (selectionMode === 'single') creditWork(id);
                else library.removeWork(id);
            }
            library.element.dataset.suppressClickUntil = String(performance.now() + 250);
            clearReturnDrag();
        });

        // ---------- Single mode: credit uncredited artworks to an artist ----------
        // The gallery lists every artwork without an artist_artwork relation.
        // A card is credited to the artist in the middle of the ball, either by
        // dragging it onto the ball or by drawing it and pressing the credit button.

        const toWork = artwork => ({
            id: artwork.id,
            title: artwork.displayedAs,
            src: artwork.pictureUrl === PSEUDO_URL ? '' : artwork.pictureUrl,
            alt: artwork.displayedAs
        });

        const centeredArtist = () => artists.get(centeredArtistId);

        const CREDIT_HINT = 'To credit: draw a card, centre an artist in the ball, then press Credit ' +
            '(or drag the card onto the ball). To remove a credit: pick an artwork floating ' +
            'around the ball, then press Remove credit (or drag it into this list).';

        const creditButton = document.createElement('button');
        creditButton.type = 'button';
        creditButton.className = 'credit-button';

        const uncreditButton = document.createElement('button');
        uncreditButton.type = 'button';
        uncreditButton.className = 'credit-button';

        const creditHint = document.createElement('p');
        creditHint.className = 'credit-hint';

        let drawnWork = null;            // gallery card picked for crediting
        let pickedCreditedWork = null;   // floating artwork picked for removing its credit
        let galleryRequestId = 0;

        const updateCreditButton = () => {
            const artist = centeredArtist();
            creditButton.textContent = artist ? `Credit to ${artist.displayedAs}` : 'Credit to an artist';
            creditButton.disabled = !drawnWork || !artist;
            uncreditButton.textContent = pickedCreditedWork
                ? `Remove credit: ${pickedCreditedWork.title}`
                : 'Remove credit';
            uncreditButton.disabled = !pickedCreditedWork;
            // One button at a time: "Remove credit" while a floating artwork is picked,
            // otherwise "Credit to …".
            uncreditButton.hidden = !pickedCreditedWork;
            creditButton.hidden = Boolean(pickedCreditedWork);
        };

        // Clicking a floating artwork picks it (or unpicks it when clicked again).
        // Only one pick is active at a time: a gallery card to credit OR a
        // floating artwork to remove the credit from. Picking one clears the other.
        const clearOrbitPick = () => {
            pickedCreditedWork = null;
            artworkOrbit.querySelectorAll('.artwork-card[aria-pressed="true"]')
                .forEach(card => card.setAttribute('aria-pressed', 'false'));
        };

        const clearGalleryPick = () => {
            drawnWork = null;
            library.clearDrawn();
        };

        const pickCreditedWork = (work, card) => {
            const picking = pickedCreditedWork?.id !== work.id;
            clearOrbitPick();
            if (picking) {
                clearGalleryPick();
                pickedCreditedWork = work;
                card.setAttribute('aria-pressed', 'true');
            }
            updateCreditButton();
            library.announce(picking
                ? `${work.title} picked. Press Remove credit to remove it from the artist.`
                : `${work.title} unpicked.`);
        };

        const loadArtworkData = () => Promise.all([
            siteController.getRelationService(ARTIST_ARTWORK).getAll(),
            siteController.getEntityService(ARTWORK).getAll()
        ]);

        // Shows the uncredited artworks (single mode) or the collection (multi mode).
        const refreshGallery = async () => {
            const requestId = ++galleryRequestId;
            drawnWork = null;

            if (selectionMode !== 'single') {
                library.actions.replaceChildren();
                library.showCollection();
                return;
            }

            try {
                const [relations, artworks] = await loadArtworkData();
                if (requestId !== galleryRequestId) return;

                const credited = new Set(relations.map(relation => relation.artworkId));
                library.showDeck({
                    name: 'Uncredited artworks',
                    description: 'not credited to any artist yet',
                    emptyMessage: 'Every artwork is credited to an artist.',
                    cardHint: 'To credit it, drag it onto the crystal ball. ' +
                        'The artist in the middle of the ball gets the credit.',
                    works: artworks.filter(artwork => !credited.has(artwork.id)).map(toWork)
                });
                creditHint.textContent = CREDIT_HINT;
                // Only insert once, so a focused credit button keeps its focus.
                if (!library.actions.contains(creditButton)) {
                    library.actions.replaceChildren(creditButton, uncreditButton, creditHint);
                }
                updateCreditButton();
            } catch (error) {
                if (requestId !== galleryRequestId) return;
                console.error("Uncredited artworks could not be loaded:", error);
                library.actions.replaceChildren();
                library.showDeck({
                    name: 'Uncredited artworks',
                    works: [],
                    emptyMessage: 'Uncredited artworks could not be loaded.'
                });
            }
        };

        const creditWork = async workId => {
            const artist = centeredArtist();
            if (!artist) {
                library.announce('Choose an artist in the crystal ball first.');
                return false;
            }

            try {
                const [relations, artworks] = await loadArtworkData();
                const artwork = artworks.find(candidate => String(candidate.id) === String(workId));
                if (!artwork) return false;

                if (relations.some(relation => relation.artworkId === artwork.id)) {
                    await refreshGallery();
                    library.announce(`${artwork.displayedAs} is already credited.`);
                    return false;
                }

                await siteController.getRelationService(ARTIST_ARTWORK)
                    .add({artistId: artist.id, artworkId: artwork.id});

                await refreshGallery();
                showArtworks();

                const message = `${artwork.displayedAs} was credited to ${artist.displayedAs}.`;
                creditHint.textContent = message;
                library.announce(message);
                return true;
            } catch (error) {
                console.error("Artwork could not be credited:", error);
                library.announce('The artwork could not be credited.');
                return false;
            }
        };

        // Removes the credit between an artwork and the selected artist(s) shown around the ball.
        const uncreditWork = async workId => {
            const artistIds = new Set(selectedIds);
            if (artistIds.size === 0) return false;

            try {
                const [relations, artworks] = await loadArtworkData();
                const artwork = artworks.find(candidate => String(candidate.id) === String(workId));
                if (!artwork) return false;

                const credits = relations.filter(relation =>
                    relation.artworkId === artwork.id && artistIds.has(relation.artistId));
                if (credits.length === 0) return false;

                // Same approach as the framework's connector (relationController.removeByIndex):
                // relation ids are not reliably unique (workbench-added rows all use "_"),
                // so remove the exact rows from the relation table instead of by id.
                credits.forEach(credit => relations.splice(relations.indexOf(credit), 1));

                const names = credits
                    .map(credit => artists.get(credit.artistId)?.displayedAs)
                    .filter(Boolean)
                    .join(', ');
                const stillCredited = relations.some(relation => relation.artworkId === artwork.id);

                pickedCreditedWork = null;
                await refreshGallery();
                showArtworks();

                const message = `${artwork.displayedAs} is no longer credited to ${names || 'this artist'}.` +
                    (stillCredited ? ' It is still credited to another artist.' : '');
                creditHint.textContent = message;
                library.announce(message);
                return true;
            } catch (error) {
                console.error("Credit could not be removed:", error);
                library.announce('The credit could not be removed.');
                return false;
            }
        };

        uncreditButton.onclick = async () => {
            if (!pickedCreditedWork) return;
            const id = String(pickedCreditedWork.id);
            await uncreditWork(id);
            // Focus the artwork's card in the uncredited list, if it landed there.
            const heading = library.element.querySelector('h2');
            heading.tabIndex = -1;
            const card = [...library.element.querySelectorAll('.tarot-card')]
                .find(candidate => candidate.dataset.workId === id);
            (card ?? heading).focus({preventScroll: true});
        };

        // Drawing (clicking / Enter on) a card picks it for the credit button.
        library.element.addEventListener('artworkselect', event => {
            if (selectionMode !== 'single') return;
            clearOrbitPick();
            drawnWork = event.detail.work;
            updateCreditButton();
        });

        creditButton.onclick = async () => {
            if (!drawnWork) return;
            await creditWork(drawnWork.id);
            // The credited card is gone and the button is disabled: move focus into the deck.
            const heading = library.element.querySelector('h2');
            heading.tabIndex = -1;
            (library.element.querySelector('.tarot-card[draggable="true"]') ?? heading)
                .focus({preventScroll: true});
        };

        const showArtworks = async () => {
            const requestId = ++artworkRequestId;

            const artistIds = new Set(selectedIds);

            artworkOrbit.replaceChildren();
            artworkOrbit.removeAttribute("aria-busy");
            pickedCreditedWork = null; // the picked card is gone with the old orbit
            updateCreditButton();

            if (artistIds.size === 0) return;

            artworkOrbit.setAttribute("aria-busy", "true");

            try {
                const [relations, artworks] = await Promise.all([
                    siteController.getRelationService(ARTIST_ARTWORK).getAll(),
                    siteController.getEntityService(ARTWORK).getAll()
                ]);

                if (requestId !== artworkRequestId) return;

                const artworkIds = new Set(
                    relations
                        .filter(relation => artistIds.has(relation.artistId))
                        .map(relation => relation.artworkId)
                );

                const selectedArtworks = artworks.filter(
                    artwork => artworkIds.has(artwork.id)
                );

                selectedArtworks.forEach((artwork, index) => {
                    const angle =
                        (-135 + (360 / selectedArtworks.length) * index)
                        * Math.PI / 180;

                    const item = document.createElement("li");
                    item.className = "floating-artwork";

                    item.style.left = `${50 + Math.cos(angle) * 47}%`;
                    item.style.top = `${50 + Math.sin(angle) * 47}%`;
                    item.style.setProperty("--float-delay", `${index * -0.8}s`);

                    // Multi mode: click or drag into the gallery to collect.
                    // Single mode: click to pick for "Remove credit", or drag into the
                    // gallery (the uncredited list) to remove the credit directly.
                    const collecting = selectionMode === "multi";
                    const card = document.createElement("button");
                    card.type = "button";
                    card.draggable = true;
                    card.className = "artwork-card";
                    const work = toWork(artwork);

                    if (collecting) {
                        card.title = `${artwork.displayedAs} – drag into the gallery or click to add`;
                        card.setAttribute('aria-label', `Add ${artwork.displayedAs} to the gallery`);
                    } else {
                        card.title = `${artwork.displayedAs} – click, then "Remove credit", or drag into the gallery`;
                        card.setAttribute('aria-label', `${artwork.displayedAs}, credited artwork`);
                        card.setAttribute('aria-pressed', 'false');
                    }

                    card.onclick = event => {
                        if (event.detail !== 0 && performance.now() < suppressArtworkClickUntil) return;
                        if (collecting) library.addWork(work);
                        else pickCreditedWork(work, card);
                    };
                    card.addEventListener('dragstart', event => {
                        if (!event.dataTransfer) return;
                        activeDraggedWork = work;
                        event.dataTransfer.effectAllowed = collecting ? 'copy' : 'move';
                        event.dataTransfer.setData(ARTWORK_DRAG_TYPE, String(work.id));
                        event.dataTransfer.setDragImage(card, card.clientWidth / 2, card.clientHeight / 2);
                        card.classList.add('is-dragging');
                        library.element.classList.add('can-drop');
                    });
                    card.addEventListener('dragend', () => {
                        suppressArtworkClickUntil = performance.now() + 250;
                        card.classList.remove('is-dragging');
                        clearArtworkDrag();
                    });

                    const image = document.createElement("img");
                    image.alt = "";
                    image.draggable = false;
                    image.decoding = "async";
                    image.referrerPolicy = "no-referrer";

                    image.onerror = () => {
                        image.remove();
                        card.classList.add("without-image");
                    };

                    const pictureUrl = artwork.pictureUrl?.trim();

                    if (pictureUrl && pictureUrl !== PSEUDO_URL) {
                        image.src = pictureUrl;
                        card.append(image);
                    } else {
                        card.classList.add("without-image");
                    }

                    const caption = document.createElement("span");
                    caption.className = "artwork-caption";
                    caption.textContent = artwork.displayedAs;

                    card.append(caption);
                    item.append(card);
                    artworkOrbit.append(item);
                });
            } catch (error) {
                if (requestId !== artworkRequestId) return;

                console.error("Artworks could not be loaded:", error);

                const message = document.createElement("li");
                message.className = "artwork-message";
                message.textContent = "Artworks could not be loaded.";

                artworkOrbit.append(message);
            } finally {
                if (requestId === artworkRequestId) {
                    artworkOrbit.removeAttribute("aria-busy");
                }
            }
        };

        const selectArtist = artist => {
            siteController.setSelection({
                entityName: ARTIST,
                entity: artist
            });
        };

        // Hold select: keeping the pointer pressed for 0.5s selects.
        // A short click/browsing only centres.
        const HOLD_MS = 500;
        let holdTimer = null;
        let holdFired = false;

        const cancelHold = () => {
            clearTimeout(holdTimer);
            holdTimer = null;
            ring.querySelectorAll(".dwelling")
                .forEach(b => b.classList.remove("dwelling"));
        };

        // select if not selected, otherwise deselect
        const toggleArtist = artist => {
            if (!selectedIds.has(artist.id)) {
                selectArtist(artist);
                return;
            }

            selectedIds.delete(artist.id);
            if (selectedArtistId === artist.id) selectedArtistId = null;
            renderArtists();
            showArtworks();
        };

        const renderArtists = () => {
            const activeElement = document.activeElement;
            const focusedButtonId = ring.contains(activeElement)
                ? activeElement.dataset.artistId
                : undefined;

            ring.replaceChildren();

            if (artists.size === 0) {
                const message = document.createElement("li");
                message.className = "placeholder";
                message.textContent = loading
                    ? "Loading artists …"
                    : "No artists available.";

                ring.append(message);

                if (focusedButtonId !== undefined) {
                    ring.focus({preventScroll: true});
                }

                updateCreditButton();
                return;
            }

            const artistList = [...artists.values()];

            let centerIndex = artistList.findIndex(
                artist => artist.id === centeredArtistId
            );

            if (centerIndex < 0) {
                centerIndex = 0;
                centeredArtistId = artistList[0].id;
            }

            const visibleCount = Math.min(5, artistList.length);
            const middle = Math.floor(visibleCount / 2);

            const visibleArtists = Array.from(
                {length: visibleCount},
                (_, position) => {
                    const offset = position - middle;
                    const index =
                        (centerIndex + offset + artistList.length)
                        % artistList.length;

                    return {
                        artist: artistList[index],
                        distance: Math.abs(offset)
                    };
                }
            );

            visibleArtists.forEach(({artist, distance}) => {
                const item = document.createElement("li");
                item.className = "data-item";

                item.classList.add(
                    distance === 0
                        ? "focused"
                        : distance === 1
                            ? "adjacent"
                            : "distant"
                );

                const button = document.createElement("button");
                button.type = "button";
                button.textContent = artist.displayedAs;
                button.dataset.artistId = String(artist.id);

                button.setAttribute(
                    "aria-pressed",
                    String(selectedIds.has(artist.id))
                );

                button.onpointerdown = event => {
                    if (!event.isPrimary || event.button !== 0) return;
                    if (rev.isBusy()) return;

                    cancelHold();
                    holdFired = false;

                    if (artist.id !== centeredArtistId) {
                        // other names: centre instantly, no hold bar
                        ring.dataset.dir = "";
                        centeredArtistId = artist.id;
                        renderArtists();
                        return;
                    }

                    button.classList.add("dwelling");

                    holdTimer = setTimeout(() => {
                        holdTimer = null;
                        holdFired = true;
                        toggleArtist(artist);
                    }, HOLD_MS);
                };

                button.onpointerup = button.onpointerleave =
                    button.onpointercancel = cancelHold;

                // short clicks never (de)select; only holding does
                button.onclick = () => {
                    holdFired = false;
                };

                item.append(button);
                ring.append(item);
            });

            if (focusedButtonId !== undefined) {
                const replacement = [...ring.querySelectorAll("button")]
                    .find(button =>
                        button.dataset.artistId === focusedButtonId
                    );

                (replacement ?? ring).focus({preventScroll: true});
            }

            // The credit button names the artist in the middle of the ball.
            updateCreditButton();
        };

        const moveCenter = direction => {
            const artistList = [...artists.values()];
            if (artistList.length < 2) return;

            const currentIndex = artistList.findIndex(
                artist => artist.id === centeredArtistId
            );

            const startIndex = Math.max(0, currentIndex);
            const nextIndex =
                (startIndex + direction + artistList.length)
                % artistList.length;

            centeredArtistId = artistList[nextIndex].id;
            ring.dataset.dir = direction > 0 ? "down" : "up";
            renderArtists();
        };

        let accumulatedDelta = 0;
        let previousWheelTime = 0;
        let previousMoveTime = -Infinity;

        orb.addEventListener("wheel", event => {

            if (
                event.ctrlKey ||
                Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
                event.deltaY === 0 ||
                artists.size < 2
            ) {
                return;
            }

            event.preventDefault();
            if (rev.isBusy()) return;

            const now = performance.now();

            const unit = event.deltaMode === 1
                ? 16
                : event.deltaMode === 2
                    ? orb.clientHeight
                    : 1;

            const delta = event.deltaY * unit;

            if (
                now - previousWheelTime > 200 ||
                Math.sign(delta) !== Math.sign(accumulatedDelta)
            ) {
                accumulatedDelta = 0;
            }

            previousWheelTime = now;
            accumulatedDelta += delta;

            if (
                Math.abs(accumulatedDelta) >= 40 &&
                now - previousMoveTime >= 120
            ) {
                moveCenter(Math.sign(accumulatedDelta));
                accumulatedDelta = 0;
                previousMoveTime = now;
            }
        }, {passive: false});

        ring.addEventListener("keydown", event => {
            if (rev.handleKey(event)) return;

            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                if (rev.isBusy()) return;
                ring.focus({preventScroll: true});

                moveCenter(event.key === "ArrowDown" ? 1 : -1);
                return;
            }

            if (
                event.target === ring &&
                (event.key === "Enter" || event.key === " ")
            ) {
                event.preventDefault();
                if (rev.isBusy()) return;

                const artist = artists.get(centeredArtistId);
                if (artist) toggleArtist(artist);
            }
        });

        modeButtons.forEach(button => {
            button.onclick = () => {
                selectionMode = button.dataset.mode;

                modeButtons.forEach(modeButton => {
                    modeButton.setAttribute(
                        "aria-pressed",
                        String(modeButton.dataset.mode === selectionMode)
                    );
                });

                if (selectionMode === "single") {
                    const keepId = artists.has(selectedArtistId)
                        ? selectedArtistId
                        : [...selectedIds][0];

                    selectedIds.clear();

                    if (keepId !== undefined && artists.has(keepId)) {
                        selectArtist(artists.get(keepId));
                    }
                }
                renderArtists();
                showArtworks();
                refreshGallery();
            };
        });
        let dragStart = null;
        let suppressClickUntil = 0;

        modeRing.addEventListener("pointerdown", event => {
            if (!event.isPrimary || event.button !== 0) return;

            dragStart = {
                pointerId: event.pointerId,
                x: event.clientX,
                y: event.clientY
            };
        });

        modeRing.addEventListener("pointermove", event => {
            if (!dragStart || event.pointerId !== dragStart.pointerId) {
                return;
            }

            const dx = event.clientX - dragStart.x;
            const dy = event.clientY - dragStart.y;

            if (
                !modeRing.classList.contains("is-dragging") &&
                Math.abs(dx) > 8 &&
                Math.abs(dx) > Math.abs(dy)
            ) {
                modeRing.classList.add("is-dragging");
                modeRing.setPointerCapture(event.pointerId);
            }
        });

        const finishDrag = event => {
            if (!dragStart || event.pointerId !== dragStart.pointerId) {
                return;
            }

            const dx = event.clientX - dragStart.x;
            const wasDragging = modeRing.classList.contains("is-dragging");

            dragStart = null;
            modeRing.classList.remove("is-dragging");

            if (modeRing.hasPointerCapture(event.pointerId)) {
                modeRing.releasePointerCapture(event.pointerId);
            }

            if (!wasDragging) return;

            suppressClickUntil = performance.now() + 250;

            if (event.type === "pointerup" && Math.abs(dx) >= 30) {
                const targetMode = dx > 0 ? "multi" : "single";
                const targetButton =
                    modeRing.querySelector(`[data-mode="${targetMode}"]`);

                if (targetButton.getAttribute("aria-pressed") !== "true") {
                    targetButton.click();
                }
            }
        };

        modeRing.addEventListener("pointerup", finishDrag);
        modeRing.addEventListener("pointercancel", finishDrag);

        modeRing.addEventListener("pointerleave", () => {
            if (!modeRing.classList.contains("is-dragging")) {
                dragStart = null;
            }
        });

        modeRing.addEventListener("click", event => {
            if (event.isTrusted && performance.now() < suppressClickUntil) {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        }, {capture: true});

        // Rev-up shuffle: swipes / arrow keys spin the ring, it lands on a
        // random artist that is not selected and not the current one.
        const rev = createRevUp({
            host: orb,
            ring,
            selector: crystalSection,
            getList: () => [...artists.values()],
            getAnchorId: () => centeredArtistId,
            isExcluded: id => selectedIds.has(id),
            getArtist: id => artists.get(id),
            onLanded: artist => {
                centeredArtistId = artist.id;
                ring.dataset.dir = "";
                renderArtists();
            },
            onDragStart: cancelHold
        });

        // Allow artwork cards to be dragged; keep artist text and other elements protected.
        crystalSection.querySelector(".orb-area")
            .addEventListener("dragstart", event => {
                if (!(event.target instanceof Element) ||
                    !event.target.closest('.artwork-card')) event.preventDefault();
            });

        siteController.onSelection(({entityName, entity}) => {
            if (entityName === ARTIST) {
                artists.set(entity.id, entity);

                selectedArtistId = entity.id;
                centeredArtistId = entity.id;

                if (selectionMode === "single") {
                    selectedIds.clear();
                }

                selectedIds.add(entity.id);
            } else {
                selectedArtistId = null;

                if (selectionMode === "single") {
                    selectedIds.clear();
                }
            }

            renderArtists();
            showArtworks();
        });

        const updateArtist = ({entityName, entity}) => {
            if (entityName !== ARTIST) return;

            artists.set(entity.id, entity);
            renderArtists();
        };

        siteController.onEntityAdded(updateArtist);
        siteController.onEntityChanged(updateArtist);

        // Keep the uncredited list current when artworks are added, edited or removed.
        const refreshOnArtworkChange = ({entityName}) => {
            if (entityName === ARTWORK && selectionMode === "single") refreshGallery();
        };
        siteController.onEntityAdded(refreshOnArtworkChange);
        siteController.onEntityChanged(refreshOnArtworkChange);
        siteController.onEntityRemoved(refreshOnArtworkChange);

        siteController.onEntityRemoved(({entityName, entity}) => {
            if (entityName !== ARTIST) return;

            artists.delete(entity.id);
            selectedIds.delete(entity.id);

            if (selectedArtistId === entity.id) {
                selectedArtistId = null;
            }

            if (centeredArtistId === entity.id) {
                centeredArtistId = null;
            }
            renderArtists();
            showArtworks();
        });

        siteController.getEntityService(ARTIST).getAll()
            .then(entities => {
                entities.forEach(entity => {
                    artists.set(entity.id, entity);
                });

                loading = false;
                renderArtists();
            })
            .catch(error => {
                loading = false;

                console.error(
                    "Artists could not be loaded:",
                    error
                );

                const message = document.createElement("li");
                message.className = "placeholder";
                message.textContent =
                    "Artists could not be loaded.";

                ring.replaceChildren(message);
            });

        refreshGallery(); // the page starts in single mode: list uncredited artworks
        crystalSection.append(library.element);
        main.prepend(crystalSection);

        return content;
    };

    return {
        ...originalProjector,
        projectBodyContent
    };
};