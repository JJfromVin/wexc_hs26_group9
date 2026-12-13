'use strict';

// Original geometric placeholders, embedded as SVG data URLs. No image service.
// Replace each work.src with your actual artwork URL when connecting real data.
function placeholder(index) {
    const palettes = [
        ['#da947e', '#dfbd70', '#3e537d', '#f4dfb1'],
        ['#e7aa70', '#fae3ae', '#5b6591', '#b14f4f'],
        ['#9a99bb', '#ebc6a8', '#605078', '#d9b85f'],
        ['#b0b8b4', '#f1e2c1', '#4f6874', '#b8a052'],
        ['#dfd5c2', '#f9f0dd', '#242c40', '#c49b55'],
        ['#d5b98c', '#eedcb4', '#3b4a68', '#b96b50']
    ];
    const [bg, light, dark, gold] = palettes[index % palettes.length];
    const motifs = [
        `<ellipse cx="100" cy="120" rx="75" ry="100" fill="${light}"/><ellipse cx="265" cy="360" rx="80" ry="120" fill="${dark}"/><path d="M40 430 Q340 240 95 170 Q20 80 240 45" fill="none" stroke="${gold}" stroke-width="18"/><circle cx="250" cy="170" r="54" fill="${dark}"/><circle cx="250" cy="170" r="30" fill="${bg}"/>`,
        `<circle cx="175" cy="255" r="138" fill="${light}"/><g fill="none" stroke="${dark}" stroke-width="14"><ellipse cx="175" cy="255" rx="65" ry="126"/><ellipse cx="175" cy="255" rx="65" ry="126" transform="rotate(60 175 255)"/><ellipse cx="175" cy="255" rx="65" ry="126" transform="rotate(120 175 255)"/></g><circle cx="175" cy="255" r="25" fill="${gold}"/>`,
        `<rect x="45" y="65" width="260" height="375" rx="130" fill="${light}"/><circle cx="175" cy="192" r="100" fill="${dark}"/><circle cx="175" cy="192" r="72" fill="${bg}"/><path d="M85 370 Q175 180 265 370Z" fill="${gold}"/><path d="M175 75 V435" stroke="${dark}" stroke-width="3"/>`,
        `<g fill="none" stroke="${dark}" stroke-width="3"><ellipse cx="175" cy="250" rx="120" ry="190"/><ellipse cx="175" cy="250" rx="90" ry="155"/><ellipse cx="175" cy="250" rx="60" ry="120"/></g><circle cx="175" cy="170" r="65" fill="${light}"/><circle cx="175" cy="330" r="65" fill="${gold}"/><path d="M175 40V460" stroke="${dark}" stroke-width="3"/>`,
        `<path d="M175 50 A180 200 0 0 0 175 450Z" fill="${dark}"/><path d="M175 50 A180 200 0 0 1 175 450Z" fill="${light}"/><circle cx="175" cy="250" r="105" fill="${gold}"/><path d="M175 145 A105 105 0 0 0 175 355Z" fill="${light}"/><path d="M175 145 A105 105 0 0 1 175 355Z" fill="${dark}"/>`,
        `<circle cx="175" cy="155" r="110" fill="${light}"/><path d="M175 75L320 420H30Z" fill="${dark}"/><path d="M175 150L280 400H70Z" fill="${gold}"/><path d="M175 230L240 380H110Z" fill="${bg}"/>`
    ];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="350" height="500" viewBox="0 0 350 500"><rect width="350" height="500" fill="${bg}"/>${motifs[index % motifs.length]}<rect x="16" y="16" width="318" height="468" rx="2" fill="none" stroke="${light}" opacity=".35"/></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export const demoArtist = {
    id: 'demo-artist',
    name: 'Hilma af Klint',
    works: [
        {
            id: 'childhood',
            title: 'The Ten Largest, No. 1, Childhood',
            src: placeholder(0),
            alt: 'Abstract placeholder with coral, cream and blue ovals and a winding gold line.'
        },
        {
            id: 'youth',
            title: 'The Ten Largest, No. 3, Youth',
            src: placeholder(1),
            alt: 'Abstract placeholder with an interlocking blue flower on a warm peach ground.'
        },
        {
            id: 'adulthood',
            title: 'The Ten Largest, No. 7, Adulthood',
            src: placeholder(2),
            alt: 'Abstract placeholder with lavender circles and a golden triangle.'
        },
        {
            id: 'old-age',
            title: 'The Ten Largest, No. 9, Old Age',
            src: placeholder(3),
            alt: 'Abstract placeholder with concentric oval outlines and two pale and gold circles.'
        },
        {
            id: 'swan',
            title: 'The Swan, No. 17',
            src: placeholder(4),
            alt: 'Abstract placeholder with contrasting dark and ivory semicircles.'
        },
        // DEMO ONLY: remove demoLoading or set it to false to load this normally.
        {
            id: 'altarpiece',
            title: 'Altarpiece, No. 1',
            src: placeholder(5),
            alt: 'Abstract placeholder with nested triangles beneath a pale circular halo.',
            demoLoading: true
        }
    ]
};

// DEMO ONLY: the gallery always ends with this card, which stays in its loading state
// so the loading design can be seen. Set to false (or delete these lines) to remove it.
const SHOW_DEMO_LOADING_CARD = true;
const DEMO_LOADING_WORK = demoArtist.works.find(work => work.demoLoading === true);

// Roman numerals always derive from deck order, never from title text or IDs.
function romanNumeral(number) {
    const symbols = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let result = '';
    for (const [value, symbol] of symbols) {
        while (number >= value) {
            result += symbol;
            number -= value;
        }
    }
    return result;
}


export function createArtistLibrary() {
    const template = document.createElement('template');
    template.innerHTML = `<section class="library artist-library" aria-label="Artist library">
      <div class="atmosphere" aria-hidden="true"></div>
      <div class="library-heading">
        <p class="eyebrow">Crystal Ball · Artist library</p>
        <h2 data-library="artist-name"></h2>
        <p class="library-description" data-library="library-description"></p>
        <div class="library-actions" data-library="actions"></div>
      </div>
      <ul class="deck" data-library="artwork-deck" aria-label="Artworks"></ul>
      <p class="empty" data-library="empty-message" hidden></p>
      <p class="sr-only" data-library="library-status" role="status" aria-live="polite"></p>
    </section>`;
    const element = template.content.firstElementChild;
    const modeTitleHeading   = element.querySelector('[data-library="artist-name"]');
    const artworkCountText      = element.querySelector('[data-library="library-description"]');
    const creditActionButtons      = element.querySelector('[data-library="actions"]');
    const cardList           = element.querySelector('[data-library="artwork-deck"]');
    const emptyDeckMessage   = element.querySelector('[data-library="empty-message"]');
    const screenReaderStatus = element.querySelector('[data-library="library-status"]');
    let renderVersion = 0;

    const DEFAULT_DESCRIPTION = 'Your collected artworks';
    const DEFAULT_EMPTY_MESSAGE = 'Drag an artwork from the crystal ball here. You can also click it or press Enter to add it.';

    /**
     * Public integration point:
     * renderLibrary({id, name, works:[{id,title,src,alt}], description?, emptyMessage?, cardHint?}).
     * cardHint is the screen-reader hint on each card (what dragging it does).
     */
    function renderLibrary(artist) {
        const version = ++renderVersion;
        const works = Array.isArray(artist?.works) ? artist.works : [];
        // The demo loading card is not a real work: leave it out of the count and the empty check.
        const realCount = works.filter(work => work.demoLoading !== true).length;
        modeTitleHeading.textContent = artist?.name || 'Your artist library';
        artworkCountText.textContent =
            `${realCount} ${realCount === 1 ? 'work' : 'works'} · ${artist?.description ?? DEFAULT_DESCRIPTION}`;
        emptyDeckMessage.textContent = artist?.emptyMessage ?? DEFAULT_EMPTY_MESSAGE;
        emptyDeckMessage.hidden = realCount > 0;
        screenReaderStatus.textContent = '';
        cardList.replaceChildren();

        works.forEach((work, index) => {
            const title = String(work.title || 'Untitled');
            const li = document.createElement('li');
            const card = document.createElement('button');
            card.type = 'button';
            const isDemo = work.demoLoading === true;
            // The demo card is permanent: it cannot be dragged back to the ball or deleted.
            card.draggable = !isDemo;
            if (!isDemo) card.setAttribute('aria-description',
                artist?.cardHint ?? 'To remove it, drag it back onto the crystal ball or press Delete.');
            card.className = 'tarot-card';
            card.dataset.state = 'loading';
            card.dataset.workId = String(work.id ?? index);
            card.setAttribute('aria-busy', 'true');
            card.setAttribute('aria-label', `Loading ${title}`);
            card.setAttribute('aria-pressed', 'false');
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
            const front = card.querySelector('.card-front');
            const art = card.querySelector('.artwork');
            card.querySelector('.numeral').textContent = romanNumeral(index + 1);
            card.querySelector('.card-title-text').textContent = title;
            card.title = title;
            li.append(card);
            cardList.append(li);

            card.addEventListener('click', event => {
                if (event.detail > 0 && performance.now() < Number(element.dataset.suppressClickUntil || 0)) return;
                if (card.dataset.state === 'loading') return;
                cardList.querySelectorAll('.tarot-card').forEach(other => {
                    const drawn = other === card;
                    other.classList.toggle('is-drawn', drawn);
                    other.setAttribute('aria-pressed', String(drawn));
                });
                screenReaderStatus.textContent = `Drawn: ${title}`;
                // Optional consumer hook; this component does not navigate or mutate data.
                card.dispatchEvent(new CustomEvent('artworkselect', {
                    bubbles: true,
                    detail: {artistId: artist.id, work}
                }));
            });

            // Permanently visible loading example. No request is started for this card.
            if (isDemo) return;

            const image = new Image();
            image.alt = String(work.alt || title);
            image.decoding = 'async';
            image.draggable = false;
            let settled = false;

            function finish(failed) {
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
                    card.dataset.state = failed ? 'error' : 'ready';
                    card.setAttribute('aria-busy', 'false');
                    card.setAttribute('aria-label', failed ? `${title}. Artwork image unavailable` : title);
                    front.removeAttribute('aria-hidden');
                }));
            }

            image.onload = () => finish(false);
            image.onerror = () => finish(true);
            if (typeof work.src === 'string' && work.src.trim()) image.src = work.src;
            else finish(true);
        });
    }


    const collectedWorks = new Map();

    // Renders any deck with the permanent demo loading card at the end,
    // so the real works keep the numerals I, II, III…
    function showDeck(deck) {
        const works = [...(deck.works ?? [])];
        if (SHOW_DEMO_LOADING_CARD) works.push(DEMO_LOADING_WORK);
        renderLibrary({...deck, works});
    }

    // The works collected from the crystal ball (multi mode).
    function renderCollection() {
        showDeck({name: 'Your gallery', works: [...collectedWorks.values()]});
    }

    // Puts any drawn card back into the deck (no card selected).
    function clearDrawn() {
        element.querySelectorAll('.tarot-card.is-drawn').forEach(card => {
            card.classList.remove('is-drawn');
            card.setAttribute('aria-pressed', 'false');
        });
    }

    // Screen-reader announcement (also used by the crystal ball for crediting).
    function announce(text) {
        screenReaderStatus.textContent = text;
    }

    function addWork(work) {
        const id = String(work.id);
        if (collectedWorks.has(id)) {
            screenReaderStatus.textContent = `${work.title} is already in your gallery.`;
            return false;
        }
        collectedWorks.set(id, {...work});
        renderCollection();
        screenReaderStatus.textContent = `${work.title} was added to your gallery.`;
        return true;
    }

    function removeWork(id) {
        const work = collectedWorks.get(String(id));
        if (!work) return false;
        collectedWorks.delete(String(id));
        renderCollection();
        screenReaderStatus.textContent = `${work.title} was removed from your gallery.`;
        return true;
    }

    element.addEventListener('keydown', event => {
        const card = event.target.closest('.tarot-card');
        if (!card || event.key !== 'Delete') return;
        event.preventDefault();
        const cards = [...element.querySelectorAll('.tarot-card')];
        const index = cards.indexOf(card);
        if (!removeWork(card.dataset.workId)) return; // e.g. the demo card
        const remaining = element.querySelectorAll('.tarot-card');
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
}
