# wexc_hs26

Start file `app/client/indexDev.html`
from local server or in debug mode

## Crystal ball (Gruppe 9)

On top of the course framework, the page gets a crystal ball with the artists in it,
and a gallery of tarot cards next to it. The stand of the ball switches between two modes:

- **BOND**: crediting. The gallery lists the artworks that no artist is credited for.
  Draw a card and press *Credit to …* (or drag it onto the ball): the artist in the middle
  of the ball gets the credit. To remove a credit, pick an artwork floating around the ball
  and press *Remove credit* (or drag it into the gallery).
- **DREAM**: collecting. Select several artists; click or drag their floating artworks into
  the gallery to collect them, drag a gallery card back onto the ball to remove it.
  The collection lives in the page only and is gone after a reload.

Browse the names with the mouse wheel or the arrow keys, hold a name to select it.
Swipe over the ball (or press ArrowLeft/ArrowRight) to shuffle to a random artist.

The tests run in `app/client/AllTests.html` (framework tests and our app tests).

## How the code is organised

```
app/client/
├─ indexDev.html              start page (development data from memoryDB.js)
├─ AllTests.html              test page
├─ css/
│  ├─ crystal-ball.css        page layout, the ball, dragging between ball and gallery
│  ├─ workbench.css           the framework's explorer and workbench, in our theme
│  └─ artist-library.css      the gallery (tarot deck)
├─ img/gallery.json           pictures added as artworks at start, see galleryImages.js
└─ js/
   ├─ appProjectors.js        plugs CrystalSiteProjector into the framework
   ├─ crystalSiteProjector.js puts the parts below together and connects them to the framework
   ├─ artistLibrary.js        the gallery: tarot cards, numbered with Roman numerals
   ├─ galleryImages.js        adds the pictures of img/gallery.json as artworks
   ├─ crystal/
   │  ├─ ball/                what is in and around the ball
   │  │  ├─ artistRing.js        the artist names in the ball: browse, centre, select
   │  │  ├─ artworkOrbit.js      the artwork cards floating around the ball
   │  │  ├─ artworkToCard.js     turns an artwork entity into what a card shows
   │  │  ├─ modeSwitch.js        the BOND/DREAM switch on the stand
   │  │  └─ modes.js             the two mode names, BOND and DREAM
   │  ├─ credit/              crediting in BOND mode
   │  │  ├─ creditPanel.js       the uncredited list and the Credit / Remove credit buttons
   │  │  └─ creditController.js  data only: reads and writes the artist_artwork relation
   │  ├─ revUp/               the shuffle: the ring spins and lands on a random artist
   │  │  ├─ revUp.js             the logic: energy, physics, landing, keys
   │  │  ├─ ballEffects.js       the look: mist, swirl, glow, shake, flash
   │  │  ├─ flyingNames.js       the names flying through the ball
   │  │  ├─ sparkles.js          the little stars on the canvas
   │  │  ├─ swipeDetector.js     recognises sideways swipes over the ball
   │  │  ├─ textScramble.js      letters to glyphs and back
   │  │  └─ mathHelpers.js       clamp, lerp, smoothstep …
   │  └─ util/                small helpers used by several parts
   │     ├─ dropZone.js          makes an element accept one kind of drag
   │     └─ clickBlocker.js      ignores the click a browser fires right after a drag
   └─ test/                   our tests, registered in test/allAppTests.js
```

**How it plugs into the framework.** The framework builds the page through projectors.
`appProjectors.js` replaces the site projector with `CrystalSiteProjector`. That one is a
*decorator*: it lets the original `SiteProjector` build the page (explorer, workbench, login),
then adds the crystal ball on top. Everything else of the framework stays as it is.

**How the parts talk to each other.** The parts in `crystal/` do not know each other.
Each one gets what it needs as parameters (elements, and small functions like `isSelected`
or `onToggle`), and `crystalSiteProjector.js` connects them. That is also what makes
`CreditController` testable: the test hands it a fake site controller instead of the real one.

**Original code.** `framework/` and parts of `app/` are the course framework by Dierk König.
Where the group added something to one of those files, a comment at the top says
*Original code - Small additions: …*.

## Known workarounds

- **Removing a credit** (`creditController.js`): the relation rows are removed from the table
  directly instead of by id, because rows added in the workbench all get the id `"_"`.
  The framework's own connector does the same.
- **Credits changed in the workbench** (`crystalSiteProjector.js`): the framework sends no
  event when a relation changes. The page listens for drops on the *Artist's Artworks*
  connector instead, and refreshes the ball and the gallery a moment later.
  A cleaner fix would be a relation event in the framework.
- **Demo card** (`artistLibrary.js`): the gallery ends with a card that stays in its loading
  state, to show the loading design. Set `SHOW_DEMO_LOADING_CARD` to `false` to remove it.

## Lines of code (LOC)

Lines of the group's own code (with comments and blank lines), 4282 in total.
All numbers, including Dierk's parts, are in `HANDOFF.md`.

| Part | Files | Lines | Share |
|---|---:|---:|---:|
| CSS: crystal-ball, artist-library, workbench | 3 | 1786 | 41.7 % |
| Crystal ball: projector, ring, orbit, BOND/DREAM switch, drag & drop | 8 | 909 | 21.2 % |
| Rev-up shuffle: logic, effects, names, sparkles, swipe, helpers | 7 | 808 | 18.9 % |
| Crediting: credit panel and controller | 2 | 306 | 7.1 % |
| Artist library and gallery images | 3 | 284 | 6.6 % |
| App tests | 6 | 189 | 4.4 % |

```
CSS              ██████████████████████████████████████████  41.7 %
Crystal ball     █████████████████████                       21.2 %
Rev-up shuffle   ███████████████████                         18.9 %
Crediting        ███████                                      7.1 %
Artist library   ███████                                      6.6 %
App tests        ████                                         4.4 %
```

<!--
Whole project, 6851 lines:
  Group 9                                      4282 lines   62.5 %
  Dierk's app template (small additions)       1149 lines   16.8 %
  Dierk's framework (untouched)                1420 lines   20.7 %
Counted at commit 229b880.
-->
