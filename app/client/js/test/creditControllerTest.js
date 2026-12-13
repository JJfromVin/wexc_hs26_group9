import {test}             from "../../../../framework/client/js/util/test.js";
import {CreditController} from "../crystal/credit/creditController.js";
import {ARTWORK, ARTIST_ARTWORK} from "../appTypes.js";

/**
 * A fake site controller: only the two services CreditController uses, backed by plain arrays.
 * Each test builds its own, so no test sees the changes of another.
 * Artworks 1, 2, 3; artist "a" is credited for artwork 1 and artist "b" for 1 and 2.
 */
const FakeSiteController = () => {
    const artworks  = [{id: "1", displayedAs: "One"}, {id: "2", displayedAs: "Two"}, {id: "3", displayedAs: "Three"}];
    const relations = [
        {id: "_", artistId: "a", artworkId: "1"},
        {id: "_", artistId: "b", artworkId: "1"},
        {id: "_", artistId: "b", artworkId: "2"}
    ];
    return {
        relations, // the test looks into it to see what changed
        getEntityService:   name => name === ARTWORK ? {getAll: () => Promise.resolve(artworks)} : undefined,
        getRelationService: name => name === ARTIST_ARTWORK ? {
            getAll: () => Promise.resolve(relations),
            add:    relation => {
                relations.push(relation);
                return Promise.resolve(relation);
            }
        } : undefined
    };
};

const idsOf = list => list.map(entry => entry.id).join(",");

test("creditController: reading")(assert => {
    assert.async("uncredited and per artist", async () => {
        const creditController = CreditController(FakeSiteController());

        assert.is(idsOf(await creditController.uncreditedArtworks()), "3", "only artwork 3 has no artist");
        assert.is(idsOf(await creditController.artworksOf(new Set(["a"]))),      "1",   "artist a");
        assert.is(idsOf(await creditController.artworksOf(new Set(["a", "b"]))), "1,2", "two artists, artwork 1 only once");
        assert.is(idsOf(await creditController.artworksOf(new Set())),           "",    "no artists, no artworks");
    });
});

test("creditController: credit")(assert => {
    assert.async("credit an uncredited artwork", async () => {
        const site = FakeSiteController();
        const {artwork, credited} = await CreditController(site).credit("3", "a");

        assert.is(credited,                 true,  "credited");
        assert.is(artwork.displayedAs,      "Three", "returns the artwork");
        assert.is(site.relations.length,    4,     "one relation added");
        assert.is(site.relations[3].artistId,  "a", "to artist a");
        assert.is(site.relations[3].artworkId, "3", "for artwork 3");
    });
    assert.async("credit an already credited artwork", async () => {
        const site = FakeSiteController();
        const {artwork, credited} = await CreditController(site).credit("2", "a");

        assert.is(credited,              false, "not credited a second time");
        assert.is(artwork.id,            "2",   "still returns the artwork");
        assert.is(site.relations.length, 3,     "nothing added");
    });
    assert.async("credit an unknown artwork", async () => {
        const site = FakeSiteController();
        const {artwork, credited} = await CreditController(site).credit("99", "a");

        assert.is(artwork,               undefined, "no artwork");
        assert.is(credited,              false,     "not credited");
        assert.is(site.relations.length, 3,         "nothing added");
    });
});

test("creditController: uncredit")(assert => {
    assert.async("remove one of two credits", async () => {
        const site = FakeSiteController();
        const {removedArtistIds, stillCredited} = await CreditController(site).uncredit("1", new Set(["a"]));

        assert.is(removedArtistIds.join(","), "a",  "artist a removed");
        assert.is(stillCredited,              true, "artist b keeps artwork 1");
        assert.is(site.relations.length,      2,    "one relation gone");
        assert.is(site.relations.some(relation => relation.artistId === "b" && relation.artworkId === "1"),
                  true, "the right row stayed, although all ids are \"_\"");
    });
    assert.async("remove the last credit", async () => {
        const site = FakeSiteController();
        const {removedArtistIds, stillCredited} = await CreditController(site).uncredit("2", new Set(["b"]));

        assert.is(removedArtistIds.join(","), "b",   "artist b removed");
        assert.is(stillCredited,              false, "artwork 2 has no artist any more");
        assert.is(site.relations.length,      2,     "one relation gone");
    });
    assert.async("artist without a credit for it", async () => {
        const site = FakeSiteController();
        const {removedArtistIds} = await CreditController(site).uncredit("3", new Set(["a"]));

        assert.is(removedArtistIds.length, 0, "nothing to remove");
        assert.is(site.relations.length,   3, "nothing removed");
    });
});
