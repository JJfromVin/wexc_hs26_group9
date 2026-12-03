import {SiteProjector} from "../../../framework/client/js/projector/siteProjector.js";
import {dom} from "../../../framework/client/js/util/dom.js";
import {ARTIST} from "./appTypes.js";

export const CrystalSiteProjector = siteController => {
    const originalProjector = SiteProjector(siteController);

    const projectBodyContent = () => {
        // Bestehende Anwendung mit Formularen und Datenverbindungen behalten.
        const content = originalProjector.projectBodyContent();
        const [header, main] = content;

        header.querySelector("h1").textContent = "Crystal ball";

        const [crystalSection] = dom(`
            <section class="crystal-selector" aria-label="Künstlerauswahl">
                <div class="orb-area">
                    <div class="orb">
                        <ul class="item-ring"
                            tabindex="0"
                            aria-label="Künstler: mit Pfeiltasten blättern, mit Enter auswählen">
                            <li class="placeholder">
                                Künstler werden geladen …
                            </li>
                        </ul>
                    </div>

                    <div class="stand" aria-hidden="true">
                        <div class="stand-neck"></div>
                        <div class="stand-foot"></div>
                    </div>

                    <div class="selection-mode"
                         role="group"
                         aria-label="Auswahlmodus">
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

                <aside class="selection"
                       aria-labelledby="crystal-selection-title">
                    <p class="eyebrow">Deine Auswahl</p>

                    <h2 id="crystal-selection-title">
                        Ein kleiner Fund
                    </h2>

                    <p class="selection-copy">
                        Hier erscheinen deine ausgewählten Künstler.
                    </p>

                    <ul class="selected-items"></ul>
                </aside>
            </section>
        `);

        const orb = crystalSection.querySelector(".orb");
        const ring = crystalSection.querySelector(".item-ring");
        const selectedItems = crystalSection.querySelector(".selected-items");
        const modeButtons = crystalSection.querySelectorAll("[data-mode]");

        const artists = new Map();
        const selectedIds = new Set();

        // Aktuell bearbeiteter Künstler.
        let selectedArtistId = null;

        // Künstler in der Mitte der Kugel.
        // Durchblättern verändert die Auswahl nicht.
        let centeredArtistId = null;

        let selectionMode = "single";
        let loading = true;

        const selectArtist = artist => {
            siteController.setSelection({
                entityName: ARTIST,
                entity: artist
            });
        };

        const renderArtists = () => {
            // Tastaturfokus vor dem Neuaufbau merken.
            const activeElement = document.activeElement;
            const focusedButtonId = ring.contains(activeElement)
                ? activeElement.dataset.artistId
                : undefined;

            ring.replaceChildren();
            selectedItems.replaceChildren();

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

            // Maximal fünf Künstler kreisförmig anordnen.
            // Jeder Künstler erscheint höchstens einmal.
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

                button.onclick = () => {
                    if (artist.id !== centeredArtistId) {
                        centeredArtistId = artist.id;
                        renderArtists();
                        return;
                    }

                    selectArtist(artist);
                };

                item.append(button);
                ring.append(item);
            });

            // Auswahlkarte aufbauen.
            selectedIds.forEach(id => {
                const artist = artists.get(id);
                if (!artist) return;

                const item = document.createElement("li");
                item.className = "selected-item";

                const name = document.createElement("span");
                name.textContent = `✧ ${artist.displayedAs}`;
                item.append(name);

                if (selectionMode === "multi") {
                    const removeButton = document.createElement("button");
                    removeButton.type = "button";
                    removeButton.className = "remove-selection";
                    removeButton.textContent = "×";

                    removeButton.setAttribute(
                        "aria-label",
                        `${artist.displayedAs} aus Auswahl entfernen`
                    );

                    removeButton.onclick = () => {
                        // Nur aus der Merkliste entfernen.
                        // Der Datensatz bleibt erhalten.
                        selectedIds.delete(id);
                        renderArtists();

                        const nextButton =
                            selectedItems.querySelector("button");

                        const multiButton =
                            crystalSection.querySelector('[data-mode="multi"]');

                        (nextButton ?? multiButton).focus({
                            preventScroll: true
                        });
                    };

                    item.append(removeButton);
                }

                selectedItems.append(item);
            });

            // Tastaturfokus nach dem Neuaufbau wiederherstellen.
            if (focusedButtonId !== undefined) {
                const replacement = [...ring.querySelectorAll("button")]
                    .find(button =>
                        button.dataset.artistId === focusedButtonId
                    );

                (replacement ?? ring).focus({preventScroll: true});
            }
        };

        // Durch die Künstler blättern, ohne sie auszuwählen.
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
            renderArtists();
        };

        // Mausrad und Trackpad.
        let accumulatedDelta = 0;
        let previousWheelTime = 0;
        let previousMoveTime = -Infinity;

        orb.addEventListener("wheel", event => {
            // Browser-Zoom und horizontale Gesten nicht abfangen.
            if (
                event.ctrlKey ||
                Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
                event.deltaY === 0 ||
                artists.size < 2
            ) {
                return;
            }

            event.preventDefault();

            const now = performance.now();

            // Mausrad-Einheiten auf Pixel annähern.
            const unit = event.deltaMode === 1
                ? 16
                : event.deltaMode === 2
                    ? orb.clientHeight
                    : 1;

            const delta = event.deltaY * unit;

            // Nach einer Pause oder einem Richtungswechsel neu beginnen.
            if (
                now - previousWheelTime > 200 ||
                Math.sign(delta) !== Math.sign(accumulatedDelta)
            ) {
                accumulatedDelta = 0;
            }

            previousWheelTime = now;
            accumulatedDelta += delta;

            // Kleine Trackpad-Bewegungen sammeln.
            // Schnelle Ereignisse nicht zu vielen Wechseln werden lassen.
            if (
                Math.abs(accumulatedDelta) >= 40 &&
                now - previousMoveTime >= 120
            ) {
                moveCenter(Math.sign(accumulatedDelta));
                accumulatedDelta = 0;
                previousMoveTime = now;
            }
        }, {passive: false});

        // Tastaturbedienung.
        ring.addEventListener("keydown", event => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                ring.focus({preventScroll: true});

                moveCenter(event.key === "ArrowDown" ? 1 : -1);
                return;
            }

            // Wenn die Liste selbst fokussiert ist:
            // den mittleren Künstler mit Enter oder Leertaste auswählen.
            if (
                event.target === ring &&
                (event.key === "Enter" || event.key === " ")
            ) {
                event.preventDefault();

                const artist = artists.get(centeredArtistId);
                if (artist) selectArtist(artist);
            }
        });

        // Zwischen Single und Multi umschalten.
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
                    // Aktuell bearbeiteten Künstler behalten.
                    // Falls keiner aktiv ist, ersten Merkliste-Eintrag nehmen.
                    const keepId = artists.has(selectedArtistId)
                        ? selectedArtistId
                        : [...selectedIds][0];

                    selectedIds.clear();

                    if (keepId !== undefined && artists.has(keepId)) {
                        selectArtist(artists.get(keepId));
                    }
                }

                renderArtists();
            };
        });

        // Auswahl aus Kugel, ursprünglicher Liste oder Beziehungen übernehmen.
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
        });

        // Neue und bearbeitete Künstler aktualisieren.
        const updateArtist = ({entityName, entity}) => {
            if (entityName !== ARTIST) return;

            artists.set(entity.id, entity);
            renderArtists();
        };

        siteController.onEntityAdded(updateArtist);
        siteController.onEntityChanged(updateArtist);

        // Gelöschte Künstler aus Kugel und Auswahl entfernen.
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
        });

        // Vorhandene Künstler laden.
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

        main.prepend(crystalSection);

        return content;
    };

    return {
        ...originalProjector,
        projectBodyContent
    };
};