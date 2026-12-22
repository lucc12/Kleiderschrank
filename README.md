# Auszug

Digitaler Kleiderschrank als Web-App: Schrank aufziehen, durch die Stange wischen, Outfit auf den Boden legen lassen, an der Figur ansehen.

## Starten

Kein Build nötig. Im Ordner `python3 -m http.server` ausführen und `http://localhost:8000` öffnen.
Für GitHub Pages: Settings → Pages → „Deploy from a branch“ → `main`, Ordner `/ (root)`.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `index.html`, `stil.css` | Oberfläche |
| `js/app.js` | Bedienung, Texte, Speichern im Browser (localStorage) |
| `js/buehne.js` | 3D-Raum, Auszug, Pendelbewegung, Kameras |
| `js/stoff.js` | Laden der Modelle, Stoff-Shader (Gewebe, Muster, Nähte) |
| `js/stil.js` | Outfit-Bewertung, Lücken, Kaufprüfung |
| `js/daten.js` | Arten, Anlässe, Beispielschrank |
| `models/` | Kleidung in drei Zuständen: hängend, liegend, getragen |
| `werkstatt/` | Skripte, mit denen die Modelle erzeugt wurden |

Test der Outfit-Logik: `npm test`

## Bewertung

Farbharmonie (Winkel im OKLCH-Farbraum), Helligkeitskontrast, Förmlichkeit, Muster, Wärme gegen Temperatur, Anlass und Tragepause. Gewichte und Wärmepunkte sind Heuristiken und stehen in `js/stil.js` und `js/daten.js`.

## Modelle neu erzeugen

`werkstatt/`: `body.py` (Figur) → `garments.py` (Schnittmuster und Stoffsimulation mit `cloth.c`) → `shoes.py` → `post.py` (Kragen, Knöpfe, Nahtkarten, Export). Die Skripte laufen aus einem Arbeitsordner, `cloth.c` und `ras.c` werden vorher als gemeinsame Bibliotheken übersetzt. Die Körperdaten kommen aus dem MakeHuman-Repository.

## Fremde Bestandteile

- three.js r186, MIT (`vendor/three-LICENSE.txt`)
- Schrift Anybody, SIL Open Font License (`fonts/anybody-LICENSE.txt`)
- Körper-Grundform: MakeHuman base mesh, CC0
