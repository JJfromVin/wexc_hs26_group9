export { createDropZone }

/**
 * Makes an element accept drops of one drag type (HTML drag and drop).
 * While an accepted item is dragged over it, the element gets the hover class.
 * @param { HTMLElement } zone
 * @param { Object }      options
 * @param { string }      options.dragType   - the dataTransfer type that is accepted, e.g. "application/x-crystal-artwork"
 * @param { () => boolean } options.isActive - false when none of our own drags is running
 * @param { () => string }  options.dropEffect - "move" or "copy"; must match the source's effectAllowed
 * @param { string }      options.hoverClass - CSS class while an accepted item is over the zone
 * @param { (id: string) => void } options.onDrop - gets the data that was set for dragType
 */
const createDropZone = (zone, { dragType, isActive, dropEffect, hoverClass, onDrop }) => {

    const accepts = event =>
        isActive() && [...(event.dataTransfer?.types ?? [])].includes(dragType);

    zone.addEventListener("dragenter", event => {
        if (!accepts(event)) return;
        event.preventDefault();                       // allows the drop
        zone.classList.add(hoverClass);
    });
    zone.addEventListener("dragover", event => {
        if (!accepts(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = dropEffect(); // otherwise the browser refuses the drop
        zone.classList.add(hoverClass);
    });
    zone.addEventListener("dragleave", event => {
        // dragleave also fires when moving onto a child element: only react when really leaving
        if (!(event.relatedTarget instanceof Node) || !zone.contains(event.relatedTarget)) {
            zone.classList.remove(hoverClass);
        }
    });
    zone.addEventListener("drop", event => {
        if (!accepts(event)) return;
        event.preventDefault();
        onDrop(event.dataTransfer.getData(dragType));
    });
};
