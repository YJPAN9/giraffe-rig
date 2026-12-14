# Low-Poly-Giraffe mit Rig

Eine Giraffe aus einfachen geometrischen Formen, modelliert mit [Sculta](https://github.com/wrong-nebula/sculta),
gerigged und animiert mit [BoneDry](https://github.com/wrong-nebula/bonedry) und im Browser mit Three.js
bewegbar.

## Starten

Die Seite lädt die Modelle per `fetch`, darum braucht sie einen lokalen Server (über `file://` geht es nicht):

```sh
cd WebOL
python3 -m http.server 8765
```

Dann http://127.0.0.1:8765 öffnen. Three.js kommt vom CDN, beim ersten Laden ist also Internet nötig.

## Was die Seite kann

- **Animation:** drei Clips aus BoneDry: *Gehen* (Passgang), *Fressen*, *Ruhen*, dazu Pause und Tempo.
- **Pose:** ein Regler pro Gelenk (11 Gelenke, Grenzwinkel aus dem Rig). Ein Regler stoppt die Animation.
- **Skelett anzeigen:** Gelenkpunkte (gelb), Knochen und Endpunkte (blau); das Modell wird durchsichtig.
- **Zufallspose** und **Zurücksetzen**.

## Dateistruktur

```
WebOL/
├── index.html              Seite
├── css/style.css           Layout und Gestaltung
├── js/
│   ├── main.js             Szene, Laden, Animation, Bedienfeld
│   └── rig.js              Vorwärtskinematik (GiraffeRig) und Skelettanzeige (SkeletonView)
├── source/
│   ├── giraffe.sculta      Modell (Sculta-Pipe), jedes Glied ein eigenes Teil
│   └── giraffe_rig.bd      Rig und Clips (BoneDry-Pipe)
├── models/
│   ├── giraffe.glb         Modell mit Farben (Sculta)
│   ├── giraffe_rigged.glb  Rig mit den Clips walk/eat/idle (BoneDry)
│   └── giraffe_rig.json    Gelenke für die Website (aus giraffe_rig.bd erzeugt)
├── images/
│   ├── giraffe.png         4-Ansichten-Vorschau (Sculta)
│   └── giraffe_rig.png     8-Bild-Kontaktbogen des Gehen-Clips (BoneDry)
└── tools/
    ├── build.sh            baut alles neu
    └── extract-rig.mjs     liest joint(...) aus der .bd-Datei → JSON
```

## Neu bauen

Nach einer Änderung an `source/giraffe.sculta` oder `source/giraffe_rig.bd`:

```sh
./tools/build.sh
```

Das Skript erwartet `sculta` und `bonedry` auf dem `PATH` oder in `~/.local/bin` und ruft Node für
`extract-rig.mjs` auf.

## Das Rig

| Gelenk | Eltern → Kind | Achse | Bereich |
|---|---|---|---|
| `j_neck` | body → neck | Y (nicken) | −30° … 45° |
| `j_head` | neck → head | Y | −45° … 50° |
| `j_hip_fl/fr` | body → Oberschenkel vorn | Y | −40° … 40° |
| `j_hip_bl/br` | body → Oberschenkel hinten | Y | −40° … 40° |
| `j_knee_fl/fr` | Ober- → Unterschenkel vorn | Y | −10° … 90° |
| `j_knee_bl/br` | Ober- → Unterschenkel hinten | Y | −90° … 10° |
| `j_tail` | body → tail | X (seitlich) | −40° … 40° |

Positive Winkel um Y drehen nach vorn/unten. Die Koordinaten sind Z-up in Metern wie in Sculta, die
Website rechnet sie in das Y-up-System von Three.js um.

## Hinweise zur Umsetzung

- **Starres Rig statt Skinning:** Jedes Glied ist ein eigenes Sculta-Teil und bewegt sich als Ganzes. Das
  passt zum Low-Poly-Stil, und es gibt keine verzerrten Polygone.
- **Farben:** Beim Export bekommt jedes Teil in BoneDry nur ein Material (Fell, Flecken und Hufe wären
  einfarbig). Die Website lädt deshalb Geometrie und Farben aus `giraffe.glb` und nur die Clips aus
  `giraffe_rigged.glb`. Die Spuren finden die Glieder über ihre Namen.
- **Alle Gelenke in jedem Clip angesteuert:** BoneDry simuliert nicht angesteuerte Gelenke physikalisch, sie
  würden frei pendeln. Darum hält jeder Clip ruhende Gelenke mit `from=0, to=0`.
- **Passgang:** Wie echte Giraffen bewegen sich die Beine einer Seite gemeinsam. Mit diagonalen Beinpaaren
  meldete die Kollisionsprüfung, dass sich Vorder- und Hinterbein kreuzen.
- **Überschneidungen an Gelenken sind gewollt:** Die Teile überlappen dort, damit beim Drehen keine Lücke
  entsteht. Sie sind mit `contact_exclude` aus der Kollisionsprüfung genommen. Alle anderen Teilpaare
  werden weiter geprüft.

## Prüfung

- Sculta `--strict`: alle 12 Teile wasserdicht (`WT=ok NM=0`).
- BoneDry `--strict --deny-warnings` mit Kollisionsprüfung über die Bewegung: alle drei Clips ohne Fehler und
  Warnungen, Schleifen geschlossen.
- Website in Chrome headless getestet: Modell lädt, Clips laufen, Regler und Zurücksetzen funktionieren,
  keine Fehler in der Konsole.
