# Morgenring

3D-Autorennen im Browser, auch als Web-App für den Home-Bildschirm. Fünf Gegner, 3,5 km Rundkurs, Lenken per Tastatur, Gamepad, Daumen oder durch Neigen des Handys.

**Spielen:** https://digitalvorwaerts.github.io/morgenring/

**Auf dem iPhone installieren:** Seite in Safari öffnen, „Teilen“ antippen, dann „Zum Home-Bildschirm“.

## Aufbau

Im Hauptordner liegt das fertige Spiel. Der Quellcode und die Bauskripte liegen in `quelle/`. Neu bauen: im Ordner `quelle` den Befehl `bash build/alles.sh` ausführen (Node, Python mit OpenCV und NumPy nötig). Äste, Laubbüschel, Felsen und Mauer sind in Blender gerendert. `quelle/build/blender/` enthält die Skripte, die daraus Texturen und Baumgeometrie machen; der Neubau übernimmt die fertigen Bilder aus dem Hauptordner.

## Verwendete Werke

- Fahrzeugmodell „Car Concept“: Eric Chadwick, Darmstadt Graphics Group GmbH, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Logos entfernt, vereinfacht, Anbauteile ergänzt.
- Himmel „Spruit Sunrise“: Poly Haven
- Gescannte Felsen und Mauersteine: [Poly Haven](https://polyhaven.com), CC0. In Blender vereinfacht, zur Mauer geschichtet und in Texturen gebacken
- Laubbäume und Boden: [ez-tree](https://github.com/dgreenheck/ez-tree)
- 3D-Bibliothek: [three.js](https://threejs.org)
- Schriften: Saira und Saira Condensed
