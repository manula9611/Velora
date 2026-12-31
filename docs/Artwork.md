# Catalogue and artwork

The December 2026 catalogue in `lib/films.json` uses film facts and publicity artwork from [fdfs.lk](https://fdfs.lk/). Each film links back to its listing. The numbers below match `public/art/film-{number}.webp`. The first four also have a wide banner. The build creates small posters, seat previews and phone crops from those files.

- 100 · [Eka Geyi Sokari](https://fdfs.lk/movies/ekageyi-sokari-sinhala)
- 101 · [Dune: Part Three](https://fdfs.lk/movies/dune-part-three)
- 102 · [Avengers: Doomsday](https://fdfs.lk/movies/avengers-doomsday)
- 103 · [Irandu Vaanam](https://fdfs.lk/movies/irandu-vaanam-tamil)
- 104 · [Jumanji: Open World](https://fdfs.lk/movies/jumanji-open-world)
- 105 · [Moon Walk](https://fdfs.lk/movies/moon-walk-tamil-eap)
- 106 · [Maya Bonchi](https://fdfs.lk/movies/maya-bonchi-sinhala)
- 107 · [Kotu](https://fdfs.lk/movies/kotu-sinhala-eap)
- 108 · [Eda Re](https://fdfs.lk/movies/eda-re-sinhala)
- 109 · [Coco](https://fdfs.lk/movies/coco-a-wet-heart)
- 110 · [The Hunger Games: Sunrise on the Reaping](https://fdfs.lk/movies/the-hunger-games-sunrise-on-the-reaping-1)
- 111 · [King](https://fdfs.lk/movies/king-hindi)
- 112 · [Ramayana: Rise of a Legend](https://fdfs.lk/movies/ramayana-rise-of-a-legend-tamil)
- 113 · [Teardrop Nation · Episodes 1 & 2](https://fdfs.lk/movies/teardrop-nation-episodes-1-2)
- 114 · [Avengers: Doomsday (Tamil)](https://fdfs.lk/movies/avengers-doomsday-tamil)
- 115 · [Suriya Arana](https://fdfs.lk/movies/suriya-arana-sinhala)
- 116 · [The Angry Birds Movie 3](https://fdfs.lk/movies/the-angry-birds-movie-3)
- 117 · [Asareeri](https://fdfs.lk/movies/asareeri-tamil)
- 118 · [Thagappan](https://fdfs.lk/movies/thagappan-tamil)
- 119 · [Children of Blood and Bone](https://fdfs.lk/movies/children-of-blood-and-bone-imax)
- 120 · [The Beekeeper 2](https://fdfs.lk/movies/the-beekeeper-2)
- 121 · [Ice Age: Boiling Point](https://fdfs.lk/movies/ice-age-boiling-point)
- 122 · [Narnia: The Magician’s Nephew](https://fdfs.lk/movies/narnia-the-magicians-nephew)
- 123 · [Karoshi](https://fdfs.lk/movies/karoshi)

[Eka Gei Sokari](https://www.litecinemas.lk/movies/eka-gei-sokari) uses its December release date and PG classification. [Suriya Arana](https://www.films.lk/sooriya-arana-Sinhala-film-1614.html) uses its original release date. VELORA programmes its own demo screenings. Missing runtimes and classifications are shown as TBC. No audience scores are inferred.

Film artwork belongs to the respective rights holders. These links record the sources. Confirm reuse rights before commercial distribution.

## Demo posters and banners

The staff editor offers 24 posters for fictional films. Older bookings still refer to these images by number. Keep those numbers stable when updating the catalogue.

| Files in `public/art/` | Where they appear |
| --- | --- |
| `film-0.webp` through `film-23.webp` | Staff poster picker and historical bookings |
| `wide-0.webp` through `wide-3.webp` | Banners for the first four demo films |

## Updating the images

Edit the source files in `public/art/`. The [image build](../scripts/responsive.mjs) writes small posters, seat previews and mobile crops to `public/responsive/` during `npm run dev` and `npm run build`. Adjust the crop position in the script if the subject falls outside the phone view.

Staff uploads use a separate artwork URL. Choosing a demo poster in the editor replaces the film’s uploaded poster and backdrop.
