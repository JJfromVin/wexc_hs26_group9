import {PSEUDO_URL} from "../../Constants.js";

export {artworkToCard};

/**
 * Turns an artwork as stored (displayedAs, pictureUrl) into what a card shows (title, src, alt).
 * Used by the gallery cards and the cards floating around the ball.
 * An artwork without a picture (PSEUDO_URL) gets an empty src.
 * @param { Object } artwork - entity with id, displayedAs, pictureUrl
 * @return { {id: string, title: string, src: string, alt: string} }
 */
const artworkToCard = artwork => ({
    id:    artwork.id,
    title: artwork.displayedAs,
    src:   artwork.pictureUrl === PSEUDO_URL ? "" : artwork.pictureUrl,
    alt:   artwork.displayedAs
});
