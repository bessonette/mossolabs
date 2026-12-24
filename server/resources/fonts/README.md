The fonts App\Services\Countdowns\CountdownGif draws countdown images for emails in
(CountdownGif::FONTS names each by the key a look uses).

- DejaVu Sans Bold, DejaVu Serif Bold and DejaVu Sans Mono Bold (https://dejavu-fonts.github.io/):
  `sans`, `serif`, `mono`. Licence in LICENSE-DejaVu.txt.
- From Google Fonts (https://github.com/google/fonts), under the SIL Open Font License 1.1, each
  with its copyright notice in LICENSE-OFL.txt:
  Lato Bold and Lato Black (`lato`, `lato-black`), Archivo Black (`archivo-black`), Anton
  (`anton`), Bebas Neue (`bebas-neue`), Fjalla One (`fjalla-one`), Alfa Slab One
  (`alfa-slab-one`), Abril Fatface (`abril-fatface`), Space Mono Bold (`space-mono`).

The OFL lets these be bundled and used to draw images; the fonts themselves are not sold.

`web/` holds the same nine as Latin-subset WOFF2 files from @fontsource 5.3.1 (same licence and
notices), served to clients' websites at `/f/b/{key}.woff2` for pop-ups that use them
(App\Services\Fonts\Fonts::WEB). The OFL allows serving them as web fonts; no font file is sold.
