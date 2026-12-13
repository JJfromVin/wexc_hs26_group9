export { createArtistLibrary }

// DEMO ONLY: the gallery always ends with this card, which stays in its loading state
// so the loading design can be seen. Set to false to remove it.
const SHOW_DEMO_LOADING_CARD = true;
const DEMO_LOADING_WORK = {id: "demo-loading", title: "Altarpiece, No. 1", demoLoading: true};

// Roman numerals always derive from deck order, never from title text or IDs.
const romanNumeral = number => {
    const symbols = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
    let result = "";
    for (const [value, symbol] of symbols) {
        while (number >= value) {
            result += symbol;
            number -= value;
        }
    }
    return result;
};


const createArtistLibrary = () => {
    const template = document.createElement("template");
    template.innerHTML = `<section class="library artist-library" aria-label="Artist library">
      <div class="atmosphere" aria-hidden="true"></div>
      <div class="library-heading">
        <p class="eyebrow">Crystal Ball · Artist library</p>
        <h2 data-library="mode-title"></h2>
        <p class="library-description" data-library="artwork-count"></p>
        <div class="library-actions" data-library="credit-actions"></div>
      </div>
      <ul class="deck" data-library="card-list" aria-label="Artworks"></ul>
      <p class="empty" data-library="empty-deck-message" hidden></p>
      <p class="sr-only" data-library="screen-reader-status" role="status" aria-live="polite"></p>
    </section>`;
    const element = template.content.firstElementChild;
    const modeTitleHeading    = element.querySelector("[data-library=mode-title]");
    const artworkCountText    = element.querySelector("[data-library=artwork-count]");
    const creditActionButtons = element.querySelector("[data-library=credit-actions]");
    const cardList            = element.querySelector("[data-library=card-list]");
    const emptyDeckMessage    = element.querySelector("[data-library=empty-deck-message]");
    const screenReaderStatus  = element.querySelector("[data-library=screen-reader-status]");
    let renderVersion = 0;

    const DEFAULT_DESCRIPTION = "Your collected artworks";
    const DEFAULT_EMPTY_MESSAGE = "Drag an artwork from the crystal ball here. You can also click it or press Enter to add it.";

    const renderLibrary = artist => {
        const version = ++renderVersion;
        const works = Array.isArray(artist?.works) ? artist.works : [];
        // The demo loading card is not a real work: leave it out of the count and the empty check.
        const realCount = works.filter(work => work.demoLoading !== true).length;
        modeTitleHeading.textContent = artist?.name || "Your artist library";
        artworkCountText.textContent =
            `${realCount} ${realCount === 1 ? "work" : "works"} · ${artist?.description ?? DEFAULT_DESCRIPTION}`;
        emptyDeckMessage.textContent = artist?.emptyMessage ?? DEFAULT_EMPTY_MESSAGE;
        emptyDeckMessage.hidden = realCount > 0;
        screenReaderStatus.textContent = "";
        cardList.replaceChildren();

        works.forEach((work, index) => {
            const title = String(work.title || "Untitled");
            const li = document.createElement("li");
            const card = document.createElement("button");
            card.type = "button";
            const isDemo = work.demoLoading === true;
            // The demo card is permanent: it cannot be dragged or deleted.
            card.draggable = !isDemo;
            if (!isDemo) card.setAttribute("aria-description",
                artist?.cardHint ?? "To remove it, drag it back onto the crystal ball or press Delete.");
            card.className = "tarot-card";
            card.dataset.state = "loading";
            card.dataset.workId = String(work.id ?? index);
            card.setAttribute("aria-busy", "true");
            card.setAttribute("aria-label", `Loading ${title}`);
            card.setAttribute("aria-pressed", "false");
            // Static markup only. All supplied text is assigned through textContent.
            card.innerHTML = `
          <span class="card-turn">
            <span class="card-face card-back" aria-hidden="true">
              <span class="back-emblem">✦</span>
            </span>
            <span class="card-face card-front" aria-hidden="true">
              <span class="card-top">
                <span class="ornament" aria-hidden="true">✦</span>
                <span class="numeral"></span>
                <span class="ornament" aria-hidden="true">✦</span>
              </span>
              <span class="artwork"></span>
              <span class="card-title"><span class="card-title-text"></span></span>
            </span>
          </span>`;
            const front = card.querySelector(".card-front");
            const art = card.querySelector(".artwork");
            card.querySelector(".numeral").textContent = romanNumeral(index + 1);
            card.querySelector(".card-title-text").textContent = title;
            card.title = title;
            li.append(card);
            cardList.append(li);

            card.addEventListener("click", event => {
                if (event.detail > 0 && performance.now() < Number(element.dataset.suppressClickUntil || 0)) return;
                if (card.dataset.state === "loading") return;
                cardList.querySelectorAll(".tarot-card").forEach(other => {
                    const drawn = other === card;
                    other.classList.toggle("is-drawn", drawn);
                    other.setAttribute("aria-pressed", String(drawn));
                });
                screenReaderStatus.textContent = `Drawn: ${title}`;
                // Tells the crystal ball which card was drawn; the library itself changes no data.
                card.dispatchEvent(new CustomEvent("artworkselect", {
                    bubbles: true,
                    detail: {artistId: artist.id, work}
                }));
            });

            // The demo card loads no image.
            if (isDemo) return;

            const image = new Image();
            image.alt = String(work.alt || title);
            image.decoding = "async";
            image.draggable = false;
            let settled = false;

            const finish = failed => {
                if (settled) return;
                settled = true;
                if (version !== renderVersion) return; // Ignore results from an older artist.
                if (failed) {
                    art.innerHTML = `<svg class="moon" viewBox="0 0 40 40" aria-hidden="true"><path d="M29 6A15 15 0 1 0 34 30A17 17 0 0 1 29 6Z" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;
                } else {
                    art.append(image);
                }
                // Ensure a painted back exists before starting the flip for cached images.
                requestAnimationFrame(() => requestAnimationFrame(() => {
                    if (version !== renderVersion) return;
                    card.dataset.state = failed ? "error" : "ready";
                    card.setAttribute("aria-busy", "false");
                    card.setAttribute("aria-label", failed ? `${title}. Artwork image unavailable` : title);
                    front.removeAttribute("aria-hidden");
                }));
            };

            image.onload = () => finish(false);
            image.onerror = () => finish(true);
            if (typeof work.src === "string" && work.src.trim()) image.src = work.src;
            else finish(true);
        });
    };


    const collectedWorks = new Map();

    /**
     * Renders a deck of cards, with the permanent demo loading card at the end,
     * so the real works keep the numerals I, II, III…
     * @param deck {name, works:[{id, title, src, alt}], description?, emptyMessage?, cardHint?}
     *             cardHint is the screen-reader hint on each card (what dragging it does).
     */
    const showDeck = deck => {
        const works = [...(deck.works ?? [])];
        if (SHOW_DEMO_LOADING_CARD) works.push(DEMO_LOADING_WORK);
        renderLibrary({...deck, works});
    };

    // The works collected from the crystal ball (DREAM mode, "multi" in the code).
    const renderCollection = () => {
        showDeck({name: "Your gallery", works: [...collectedWorks.values()]});
    };

    // Puts any drawn card back into the deck (no card selected).
    const clearDrawn = () => {
        element.querySelectorAll(".tarot-card.is-drawn").forEach(card => {
            card.classList.remove("is-drawn");
            card.setAttribute("aria-pressed", "false");
        });
    };

    // Screen-reader announcement (also used by the crystal ball for crediting).
    const announce = text => {
        screenReaderStatus.textContent = text;
    };

    const addWork = work => {
        const id = String(work.id);
        if (collectedWorks.has(id)) {
            screenReaderStatus.textContent = `${work.title} is already in your gallery.`;
            return false;
        }
        collectedWorks.set(id, {...work});
        renderCollection();
        screenReaderStatus.textContent = `${work.title} was added to your gallery.`;
        return true;
    };

    const removeWork = id => {
        const work = collectedWorks.get(String(id));
        if (!work) return false;
        collectedWorks.delete(String(id));
        renderCollection();
        screenReaderStatus.textContent = `${work.title} was removed from your gallery.`;
        return true;
    };

    element.addEventListener("keydown", event => {
        const card = event.target.closest(".tarot-card");
        if (!card || event.key !== "Delete") return;
        event.preventDefault();
        const cards = [...element.querySelectorAll(".tarot-card")];
        const index = cards.indexOf(card);
        if (!removeWork(card.dataset.workId)) return; // e.g. the demo card
        const remaining = element.querySelectorAll(".tarot-card");
        const next = remaining[Math.min(index, remaining.length - 1)];
        if (next) next.focus({preventScroll: true});
        else {
            modeTitleHeading.tabIndex = -1;
            modeTitleHeading.focus({preventScroll: true});
        }
    });

    renderCollection();
    return {
        element,
        actions: creditActionButtons,
        renderLibrary,
        showDeck,
        showCollection: renderCollection,
        addWork,
        removeWork,
        clearDrawn,
        announce
    };
};
