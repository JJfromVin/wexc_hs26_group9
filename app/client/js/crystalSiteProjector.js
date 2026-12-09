import {createArtistLibrary} from "./artistLibrary.js";
import {SiteProjector} from "../../../framework/client/js/projector/siteProjector.js";
import {dom} from "../../../framework/client/js/util/dom.js";
import {ARTIST, ARTWORK, ARTIST_ARTWORK} from "./appTypes.js";
import {createRevUp} from "./crystalRevUp.js";

export const CrystalSiteProjector = siteController => {
    const originalProjector = SiteProjector(siteController);

    const projectBodyContent = () => {
        const content = originalProjector.projectBodyContent();
        const [header, main] = content;
        const library = createArtistLibrary();

        header.querySelector("h1").textContent = "Crystal ball";

        const [crystalSection] = dom(`
            <section class="crystal-selector" aria-label="Künstlerauswahl">
                <div class="orb-area">
                    <div class="orb-stage">
                        <div class="orb">
                            <ul class="item-ring"
                                tabindex="0"
                                aria-label="Künstler: mit Pfeiltasten blättern, mit Enter auswählen">
                                <li class="placeholder">
                                    Künstler werden geladen …
                                </li>
                            </ul>
                        </div>
                    
                        <ul class="artwork-orbit"
                            aria-label="Artworks des ausgewählten Künstlers">
                        </ul>
                    </div>

                    <div class="stand">
                        <div class="stand-neck" aria-hidden="true"></div>

                        <div class="selection-mode"
                             role="group"
                             aria-label="Auswahlmodus"
                             title="Zum Umschalten seitlich ziehen oder anklicken">

                            <span class="mode-indicator"
                                  aria-hidden="true"></span>

                            <button type="button"
                                    data-mode="single"
                                    aria-pressed="true">
                                Single
                            </button>

                            <button type="button"
                                    data-mode="multi"
                                    aria-pressed="false">
                                Multi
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
            event.dataTransfer.dropEffect = 'copy';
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
            if (id === String(activeDraggedWork.id)) library.addWork(activeDraggedWork);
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
            if (id === returningCard.dataset.workId) library.removeWork(id);
            library.element.dataset.suppressClickUntil = String(performance.now() + 250);
            clearReturnDrag();
        });

        const showArtworks = async () => {
            const requestId = ++artworkRequestId;

            const artistIds = new Set(selectedIds);

            artworkOrbit.replaceChildren();
            artworkOrbit.removeAttribute("aria-busy");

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

                    const card = document.createElement("button");
                    card.type = "button";
                    card.draggable = true;
                    card.className = "artwork-card";
                    card.title = `${artwork.displayedAs} – in die Galerie ziehen oder anklicken`;
                    card.setAttribute('aria-label', `${artwork.displayedAs} zur Galerie hinzufügen`);
                    const work = {
                        id: artwork.id,
                        title: artwork.displayedAs,
                        src: artwork.pictureUrl === 'https://_' ? '' : artwork.pictureUrl,
                        alt: artwork.displayedAs
                    };
                    card.onclick = event => {
                        if (event.detail === 0 || performance.now() >= suppressArtworkClickUntil) {
                            library.addWork(work);
                        }
                    };
                    card.addEventListener('dragstart', event => {
                        if (!event.dataTransfer) return;
                        activeDraggedWork = work;
                        event.dataTransfer.effectAllowed = 'copy';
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

                    if (pictureUrl && pictureUrl !== "https://_") {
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

                console.error("Artworks konnten nicht geladen werden:", error);

                const message = document.createElement("li");
                message.className = "artwork-message";
                message.textContent = "Artworks konnten nicht geladen werden.";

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
                    ? "Künstler werden geladen …"
                    : "Keine Künstler vorhanden.";

                ring.append(message);

                if (focusedButtonId !== undefined) {
                    ring.focus({preventScroll: true});
                }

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
                    "Künstler konnten nicht geladen werden:",
                    error
                );

                const message = document.createElement("li");
                message.className = "placeholder";
                message.textContent =
                    "Künstler konnten nicht geladen werden.";

                ring.replaceChildren(message);
            });

        crystalSection.append(library.element);
        main.prepend(crystalSection);

        return content;
    };

    return {
        ...originalProjector,
        projectBodyContent
    };
};