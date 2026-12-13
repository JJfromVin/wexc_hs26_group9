import {ARTWORK} from "./appTypes.js";

export { addGalleryImages, titleFromFileName }

const MANIFEST_URL = "img/gallery.json";
const IMG_DIR = "img/";

/** "grumpy-aristocat.png" -> "Grumpy Aristocat" */
const titleFromFileName = fileName =>
    fileName
        .replace(/\.[^.]+$/, "")
        .replace(/[-_]+/g, " ")
        .trim()
        .replace(/(?<![\p{L}\p{N}])\p{L}/gu, ch => ch.toUpperCase());

/**
 * Adds every picture listed in img/gallery.json as an artwork that belongs
 * to no artist. New picture: put the file into img/ and add its name to the
 * manifest (a browser cannot list a folder by itself).
 */
const addGalleryImages = async db => {
    let fileNames;
    try {
        const response = await fetch(MANIFEST_URL);
        if (!response.ok) return;
        fileNames = await response.json();
    } catch (error) {
        console.warn("Gallery manifest could not be loaded:", error);
        return;
    }

    const artworks = db[ARTWORK];
    const known = new Set(artworks.map(artwork => artwork.pictureUrl));
    let nextId = Math.max(-1, ...artworks.map(artwork => Number(artwork.id))) + 1;

    fileNames.forEach(fileName => {
        const pictureUrl = IMG_DIR + encodeURIComponent(fileName);
        if (known.has(pictureUrl)) return;

        artworks.push({
            id:          String(nextId++),
            displayedAs: titleFromFileName(fileName),
            material:    "Image",
            pictureUrl
        });
    });
};
