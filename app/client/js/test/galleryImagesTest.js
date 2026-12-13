import {test}              from "../../../../framework/client/js/util/test.js";
import {titleFromFileName} from "../galleryImages.js";

test("galleryImages: titleFromFileName")(assert => {
    assert.is(titleFromFileName("grumpy-aristocat.png"),    "Grumpy Aristocat",    "hyphen becomes space, words capitalised");
    assert.is(titleFromFileName("dancing_pallbearers.jpg"), "Dancing Pallbearers", "underscore becomes space");
    assert.is(titleFromFileName("my--odd__name.webp"),      "My Odd Name",         "several separators become one space");
    assert.is(titleFromFileName("sunset.v2.png"),           "Sunset.V2",           "only the last extension is removed");
    assert.is(titleFromFileName("éclair-au-café.png"),      "Éclair Au Café",      "letters with accents are capitalised");
    assert.is(titleFromFileName("Already Nice.png"),        "Already Nice",        "spaces and capitals are kept");
});
