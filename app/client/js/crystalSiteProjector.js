import {createArtistLibrary} from "./artistLibrary.js";
import {SiteProjector} from "../../../framework/client/js/projector/siteProjector.js";
import {dom} from "../../../framework/client/js/util/dom.js";
import {ARTIST, ARTWORK, ARTIST_ARTWORK} from "./appTypes.js";
import {createRevUp} from "./crystal/revUp/revUp.js";
import {createClickBlocker} from "./crystal/util/clickBlocker.js";
import {createDropZone} from "./crystal/util/dropZone.js";
import {createModeSwitch} from "./crystal/ball/modeSwitch.js";
import {createArtistRing} from "./crystal/ball/artistRing.js";
import {createArtworkOrbit} from "./crystal/ball/artworkOrbit.js";
import {CreditController} from "./crystal/credit/creditController.js";
import {createCreditPanel} from "./crystal/credit/creditPanel.js";
import {artworkToCard} from "./crystal/ball/artworkToCard.js";
import {BOND, DREAM} from "./crystal/ball/modes.js";

export {CrystalSiteProjector};

const CrystalSiteProjector = siteController => {
    const originalProjector = SiteProjector(siteController);

    const projectBodyContent = () => {
        const content = originalProjector.projectBodyContent();
        const [header, main] = content;
        const library = createArtistLibrary();

        header.querySelector("h1").textContent = "Crystal ball";

        const [crystalSection] = dom(`
            <section class="crystal-ball" aria-label="Artist selection">
                <div class="orb-area">
                    <div class="orb-stage">
                        <div class="orb">
                            <ul class="artist-ring"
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

                        <div class="mode-switch"
                             role="group"
                             aria-label="Selection mode"
                             title="Drag sideways or click to switch">

                            <span class="mode-indicator"
                                  aria-hidden="true"></span>

                            <button type="button"
                                    data-mode="${BOND}"
                                    aria-pressed="true">
                                BOND
                            </button>

                            <button type="button"
                                    data-mode="${DREAM}"
                                    aria-pressed="false">
                                DREAM
                            </button>
                        </div>
                    </div>
                </div>
            </section>
        `);

        const orb = crystalSection.querySelector(".orb");
        const ring = crystalSection.querySelector(".artist-ring");
        const modeSwitchElement = crystalSection.querySelector(".mode-switch");

        // ---------- State ----------

        const artists = new Map();
        const selectedIds = new Set();

        let selectedArtistId = null;
        let selectionMode = BOND;
        let loading = true;

        // ---------- Data ----------

        // Reads and writes the credits, see crystal/credit/creditController.js.
        const creditController = CreditController(siteController);

        // ---------- Actions, used by the parts below ----------

        const centeredArtist = () => artists.get(artistRing.getCenteredId());

        const selectArtist = artist => {
            siteController.setSelection({
                entityName: ARTIST,
                entity:     artist
            });
        };

        // select if not selected, otherwise deselect
        const toggleArtist = artist => {
            if (!selectedIds.has(artist.id)) {
                selectArtist(artist);
                return;
            }

            selectedIds.delete(artist.id);
            if (selectedArtistId === artist.id) selectedArtistId = null;
            artistRing.render();
            showArtworks();
        };

        let artworkRequestId = 0;
        // Loads the artworks of the selected artists and lets the orbit show them.
        const showArtworks = async () => {
            const requestId = ++artworkRequestId;
            const artistIds = new Set(selectedIds);

            artworkOrbit.clear();
            creditPanel.forgetOrbitPick();

            if (artistIds.size === 0) return;
            artworkOrbit.setBusy(true);

            try {
                const artworks = await creditController.artworksOf(artistIds);
                if (requestId !== artworkRequestId) return;

                artworkOrbit.show(artworks.map(artworkToCard), selectionMode === DREAM);
            } catch (error) {
                if (requestId !== artworkRequestId) return;
                console.error("Artworks could not be loaded:", error);
                artworkOrbit.showMessage("Artworks could not be loaded.");
            } finally {
                if (requestId === artworkRequestId) artworkOrbit.setBusy(false);
            }
        };

        // BOND lists the uncredited artworks, DREAM the collected ones.
        const refreshGallery = () => {
            if (selectionMode === BOND) return creditPanel.show();
            creditPanel.hide();
            library.showCollection();
        };

        // ---------- Drag and drop between the ball and the gallery ----------

        const ARTWORK_DRAG_TYPE = "application/x-crystal-artwork";
        let activeDraggedWork = null;
        const blockLibraryClicks = createClickBlocker(library.element);

        const clearArtworkDrag = () => {
            activeDraggedWork = null;
            library.element.classList.remove("can-drop", "is-drop-over");
        };

        // Drop zone 1: floating artwork from the ball into the gallery.
        createDropZone(library.element, {
            dragType:   ARTWORK_DRAG_TYPE,
            isActive:   () => activeDraggedWork !== null,
            dropEffect: () => selectionMode === BOND ? "move" : "copy",
            hoverClass: "is-drop-over",
            onDrop:     id => {
                if (id === String(activeDraggedWork.id)) {
                    if (selectionMode === BOND) creditPanel.uncredit(id);
                    else library.addWork(activeDraggedWork);
                }
                clearArtworkDrag();
            }
        });

        // Return a collected tarot card to the crystal ball to remove it.
        const RETURN_DRAG_TYPE = "application/x-crystal-gallery-return";
        const returnZone = crystalSection.querySelector(".orb-stage");
        let returningCard = null;

        const clearReturnDrag = () => {
            returningCard?.classList.remove("is-returning");
            returningCard = null;
            returnZone.classList.remove("can-return", "is-return-over");
        };

        library.element.addEventListener("dragstart", event => {
            const card = event.target.closest(".tarot-card");
            if (!card || !event.dataTransfer) return;
            returningCard = card;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData(RETURN_DRAG_TYPE, card.dataset.workId);
            card.classList.add("is-returning");
            // BOND credits the card to the centred artist; DREAM removes it.
            const artist = centeredArtist();
            returnZone.dataset.dropLabel = selectionMode === DREAM
                ? "Drop here to remove from the gallery"
                : artist
                    ? `Drop here to credit to ${artist.displayedAs}`
                    : "Choose an artist in the crystal ball first";
            returnZone.classList.add("can-return");
        });
        library.element.addEventListener("dragend", () => {
            blockLibraryClicks();
            clearReturnDrag();
        });
        // Drop zone 2: gallery card onto the ball.
        createDropZone(returnZone, {
            dragType:   RETURN_DRAG_TYPE,
            isActive:   () => returningCard !== null,
            dropEffect: () => "move",
            hoverClass: "is-return-over",
            onDrop:     id => {
                if (id === returningCard.dataset.workId) {
                    if (selectionMode === BOND) creditPanel.credit(id);
                    else library.removeWork(id);
                }
                blockLibraryClicks();
                clearReturnDrag();
            }
        });

        // Allow artwork cards to be dragged; keep artist text and other elements protected.
        crystalSection.querySelector(".orb-area")
            .addEventListener("dragstart", event => {
                if (!(event.target instanceof Element) ||
                    !event.target.closest(".artwork-card")) event.preventDefault();
            });

        // ---------- The parts of the crystal ball ----------

        // The artwork cards floating around the ball, see crystal/ball/artworkOrbit.js.
        const artworkOrbit = createArtworkOrbit(crystalSection.querySelector(".artwork-orbit"), {
            dragType:    ARTWORK_DRAG_TYPE,
            onCardClick: (work, collecting) =>
                             collecting ? library.addWork(work) : creditPanel.pickCreditedWork(work),
            onDragStart: work => {
                activeDraggedWork = work;
                library.element.classList.add("can-drop");
            },
            onDragEnd:   clearArtworkDrag
        });

        // Crediting in BOND mode, see crystal/credit/creditPanel.js.
        const creditPanel = createCreditPanel({
            library,
            creditController,
            artworkOrbit,
            getCenteredArtist:    centeredArtist,
            getSelectedArtistIds: () => selectedIds,
            getArtistName:        id => artists.get(id)?.displayedAs,
            isActive:             () => selectionMode === BOND,
            onCreditsChanged:     () => showArtworks()
        });

        // The artist names in the ball, see crystal/ball/artistRing.js.
        const artistRing = createArtistRing(ring, orb, {
            getArtists:   () => [...artists.values()],
            isSelected:   id => selectedIds.has(id),
            isLoading:    () => loading,
            isBusy:       () => rev.isBusy(),
            interceptKey: event => rev.handleKey(event),   // the rev-up gets ArrowLeft/Right and Escape first
            onToggle:     toggleArtist,
            onRender:     creditPanel.updateButtons                // the credit button names the centred artist
        });

        // Rev-up shuffle: swipes / arrow keys spin the ring, it lands on a
        // random artist that is not selected and not the current one.
        const rev = createRevUp({
            ballElement:   orb,
            ringElement:   ring,
            rootElement:   crystalSection,
            getArtists:    () => [...artists.values()],
            getCenteredId: () => artistRing.getCenteredId(),
            isSelected:    id => selectedIds.has(id),
            getArtist:     id => artists.get(id),
            onLanded:      artist => artistRing.centerOn(artist.id),
            onDragStart:   () => artistRing.cancelHold()
        });

        // BOND/DREAM: the switch itself lives in crystal/ball/modeSwitch.js.
        // Both directions redraw; switching to BOND also trims the selection to one artist.
        createModeSwitch(modeSwitchElement, mode => {
            selectionMode = mode;

            if (selectionMode === BOND) {
                const keepId = artists.has(selectedArtistId)
                    ? selectedArtistId
                    : [...selectedIds][0];

                selectedIds.clear();

                if (keepId !== undefined && artists.has(keepId)) {
                    selectArtist(artists.get(keepId));
                }
            }
            artistRing.render();
            showArtworks();
            refreshGallery();
        });

        // ---------- Framework events: selection and changes in the workbench ----------

        siteController.onSelection(({entityName, entity}) => {
            if (entityName === ARTIST) {
                artists.set(entity.id, entity);

                selectedArtistId = entity.id;
                artistRing.setCenteredId(entity.id);

                if (selectionMode === BOND) {
                    selectedIds.clear();
                }

                selectedIds.add(entity.id);
            } else {
                selectedArtistId = null;

                if (selectionMode === BOND) {
                    selectedIds.clear();
                }
            }

            artistRing.render();
            showArtworks();
        });

        const updateArtist = ({entityName, entity}) => {
            if (entityName !== ARTIST) return;

            artists.set(entity.id, entity);
            artistRing.render();
        };

        siteController.onEntityAdded(updateArtist);
        siteController.onEntityChanged(updateArtist);

        // Keep the uncredited list current when artworks are added, edited or removed.
        const refreshOnArtworkChange = ({entityName}) => {
            if (entityName === ARTWORK && selectionMode === BOND) refreshGallery();
        };
        siteController.onEntityAdded(refreshOnArtworkChange);
        siteController.onEntityChanged(refreshOnArtworkChange);
        siteController.onEntityRemoved(refreshOnArtworkChange);

        // Credits changed in the workbench form (connector drops) send no event: catch the drop
        // here, so the ball and the gallery show the change too.
        main.addEventListener("drop", event => {
            const connector = event.target.closest?.(".dropzone");
            if (!connector?.querySelector(`#${ARTIST_ARTWORK}_connector_list`)) return;
            // the connector changes the relation asynchronously: wait until it is done
            setTimeout(() => {
                showArtworks();
                if (selectionMode === BOND) refreshGallery();
            });
        });

        siteController.onEntityRemoved(({entityName, entity}) => {
            if (entityName !== ARTIST) return;

            artists.delete(entity.id);
            selectedIds.delete(entity.id);

            if (selectedArtistId === entity.id) {
                selectedArtistId = null;
            }

            if (artistRing.getCenteredId() === entity.id) {
                artistRing.setCenteredId(null);
            }
            artistRing.render();
            showArtworks();
        });

        // ---------- Start ----------

        siteController.getEntityService(ARTIST).getAll()
            .then(entities => {
                entities.forEach(entity => {
                    artists.set(entity.id, entity);
                });

                loading = false;
                artistRing.render();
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

        refreshGallery(); // the page starts in BOND: list uncredited artworks
        crystalSection.append(library.element);
        main.prepend(crystalSection);

        return content;
    };

    return {
        ...originalProjector,
        projectBodyContent
    };
};
