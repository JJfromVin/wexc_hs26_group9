import {createClickBlocker} from "../util/clickBlocker.js";

export { createArtworkOrbit }

const FIRST_CARD_ANGLE_DEG = -135;  // the first card sits top left, the others follow clockwise
const ORBIT_RADIUS_PERCENT = 47;    // distance from the centre of the ball, in % of its size
const FLOAT_DELAY_STEP_S   = 0.8;   // each card starts its floating animation this much later

/**
 * The artwork cards floating around the crystal ball.
 * Collecting (DREAM): click or drag a card into the gallery to add it.
 * Crediting (BOND): click a card to pick it for "Remove credit", or drag it into the gallery.
 * The orbit only shows cards and reports clicks and drags; what they mean is up to the caller.
 * @param { HTMLElement } orbitList - the .artwork-orbit list
 * @param { Object } options
 * @param { string } options.dragType - dataTransfer type the cards are dragged with
 * @param { (work: Object, collecting: boolean) => void } options.onCardClick
 * @param { (work: Object) => void } options.onDragStart
 * @param { () => void } options.onDragEnd
 */
const createArtworkOrbit = (orbitList, { dragType, onCardClick, onDragStart, onDragEnd }) => {
    const blockClicks = createClickBlocker(orbitList);

    const clear = () => {
        orbitList.replaceChildren();
        orbitList.removeAttribute("aria-busy");
    };

    const setBusy = busy => busy
        ? orbitList.setAttribute("aria-busy", "true")
        : orbitList.removeAttribute("aria-busy");

    const showMessage = text => {
        const message = document.createElement("li");
        message.className   = "artwork-message";
        message.textContent = text;
        orbitList.append(message);
    };

    /** Marks the card of this work as picked, or none with null. */
    const setPicked = workId =>
        orbitList.querySelectorAll(".artwork-card[aria-pressed]").forEach(card =>
            card.setAttribute("aria-pressed", String(card.dataset.workId === String(workId))));

    const createCard = (work, collecting) => {
        const card = document.createElement("button");
        card.type           = "button";
        card.draggable      = true;
        card.className      = "artwork-card";
        card.dataset.workId = String(work.id);

        if (collecting) {
            card.title = `${work.title} – drag into the gallery or click to add`;
            card.setAttribute("aria-label", `Add ${work.title} to the gallery`);
        } else {
            card.title = `${work.title} – click, then "Remove credit", or drag into the gallery`;
            card.setAttribute("aria-label", `${work.title}, credited artwork`);
            card.setAttribute("aria-pressed", "false");
        }

        card.onclick = () => onCardClick(work, collecting);

        card.addEventListener("dragstart", event => {
            if (!event.dataTransfer) return;
            event.dataTransfer.effectAllowed = collecting ? "copy" : "move";
            event.dataTransfer.setData(dragType, String(work.id));
            event.dataTransfer.setDragImage(card, card.clientWidth / 2, card.clientHeight / 2);
            card.classList.add("is-dragging");
            onDragStart(work);
        });
        card.addEventListener("dragend", () => {
            blockClicks();
            card.classList.remove("is-dragging");
            onDragEnd();
        });

        const src = work.src?.trim();
        if (src) {
            const image = document.createElement("img");
            image.alt            = "";
            image.draggable      = false;
            image.decoding       = "async";
            image.referrerPolicy = "no-referrer";
            image.onerror = () => {
                image.remove();
                card.classList.add("without-image");
            };
            image.src = src;
            card.append(image);
        } else {
            card.classList.add("without-image");
        }

        const caption = document.createElement("span");
        caption.className   = "artwork-caption";
        caption.textContent = work.title;
        card.append(caption);

        return card;
    };

    /**
     * Replaces the cards, spread evenly on a circle around the ball.
     * @param { Array<{id, title, src}> } works
     * @param { boolean } collecting - true in DREAM mode
     */
    const show = (works, collecting) => {
        clear();
        works.forEach((work, index) => {
            const angle = (FIRST_CARD_ANGLE_DEG + (360 / works.length) * index) * Math.PI / 180;

            const item = document.createElement("li");
            item.className  = "floating-artwork";
            item.style.left = `${50 + Math.cos(angle) * ORBIT_RADIUS_PERCENT}%`;
            item.style.top  = `${50 + Math.sin(angle) * ORBIT_RADIUS_PERCENT}%`;
            item.style.setProperty("--float-delay", `${index * -FLOAT_DELAY_STEP_S}s`);

            item.append(createCard(work, collecting));
            orbitList.append(item);
        });
    };

    return { clear, setBusy, show, showMessage, setPicked };
};
