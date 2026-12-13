import {ARTWORK, ARTIST_ARTWORK} from "../../appTypes.js";

export { CreditController }

/**
 * The data side of crediting: which artwork is credited to which artist (the artist_artwork relation).
 * No DOM: it only reads and writes through the services of the site controller.
 * @param { Object } siteController
 */
const CreditController = siteController => {

    // Resolves to [artist_artwork relations, all artworks], both loaded at the same time.
    const loadArtworkData = () => Promise.all([
        siteController.getRelationService(ARTIST_ARTWORK).getAll(),
        siteController.getEntityService(ARTWORK).getAll()
    ]);

    const findArtwork = (artworks, artworkId) =>
        artworks.find(artwork => String(artwork.id) === String(artworkId));

    /** @return { Promise<Array<Object>> } the artworks no artist is credited for */
    const uncreditedArtworks = async () => {
        const [relations, artworks] = await loadArtworkData();
        const creditedIds = new Set(relations.map(relation => relation.artworkId));
        return artworks.filter(artwork => !creditedIds.has(artwork.id));
    };

    /**
     * @param { Set<string> } artistIds
     * @return { Promise<Array<Object>> } the artworks credited to at least one of these artists
     */
    const artworksOf = async artistIds => {
        const [relations, artworks] = await loadArtworkData();
        const artworkIds = new Set(relations
            .filter(relation => artistIds.has(relation.artistId))
            .map(relation => relation.artworkId));
        return artworks.filter(artwork => artworkIds.has(artwork.id));
    };

    /**
     * Credits the artwork to the artist, unless it is credited to someone already.
     * @return { Promise<{artwork: Object | undefined, credited: boolean}> }
     *         artwork is undefined when there is no artwork with this id
     */
    const credit = async (artworkId, artistId) => {
        const [relations, artworks] = await loadArtworkData();
        const artwork = findArtwork(artworks, artworkId);
        if (!artwork) return {artwork, credited: false};

        if (relations.some(relation => relation.artworkId === artwork.id)) {
            return {artwork, credited: false};
        }
        await siteController.getRelationService(ARTIST_ARTWORK).add({artistId, artworkId: artwork.id});
        return {artwork, credited: true};
    };

    /**
     * Removes the credits between the artwork and these artists.
     * @param { string }      artworkId
     * @param { Set<string> } artistIds
     * @return { Promise<{artwork: Object | undefined, removedArtistIds: Array<string>, stillCredited: boolean}> }
     *         stillCredited: another artist keeps a credit for the artwork
     */
    const uncredit = async (artworkId, artistIds) => {
        const [relations, artworks] = await loadArtworkData();
        const artwork = findArtwork(artworks, artworkId);
        if (!artwork) return {artwork, removedArtistIds: [], stillCredited: false};

        const credits = relations.filter(relation =>
            relation.artworkId === artwork.id && artistIds.has(relation.artistId));

        // Same approach as the framework's connector (relationController.removeByIndex):
        // relation ids are not reliably unique (workbench-added rows all use "_"),
        // so remove the exact rows from the relation table instead of by id.
        credits.forEach(credit => relations.splice(relations.indexOf(credit), 1));

        return {
            artwork,
            removedArtistIds: credits.map(credit => credit.artistId),
            stillCredited:    relations.some(relation => relation.artworkId === artwork.id)
        };
    };

    return { uncreditedArtworks, artworksOf, credit, uncredit };
};
