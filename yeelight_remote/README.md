# Télécommande Yeelight (Remote Ctrl V0.3) pilotée par Arduino Uno

## Ce qu'il y a sur la carte

- **U1** : SoC BLE Telink TLSR8250 (alimenté en ~3 V par les 2 piles, BAT+/BAT-).
- **EC1** : ce n'est pas un potentiomètre mais un **encodeur rotatif incrémental
  avec bouton poussoir** (type EC11). Il n'a pas de position absolue : il génère
  des impulsions en quadrature.

| Pad EC1 | Rôle                                  |
|---------|---------------------------------------|
| A       | voie A de l'encodeur                  |
| B       | voie B de l'encodeur                  |
| (sans lettre, entre A et B) | **C = commun** (normalement GND) |
| D       | bouton poussoir, côté MCU (≈2,4 V au repos, pull-up) → **Arduino D4** |
| E       | bouton poussoir, côté GND (même potentiel que C) |

> Confirmé par un ancien projet (boîtier Somfy/ESP32) : un relais branché entre
> D et E faisait bien on/off sur la lightbar (impulsion de 200 ms).

### À vérifier au multimètre (piles en place, pointe noire sur BAT-)

- A, B : ~3 V au repos (pull-up du MCU), 0 V par moments quand on tourne.
- Pad sans lettre : 0 V → c'est bien le commun/GND.
- D et E : l'un est à 0 V (GND), l'autre à ~3 V → **c'est celui à ~3 V
  qu'on câble sur l'Arduino** (appelé SW ci-dessous).

## Principe

Un contact fermé de l'encodeur = la ligne tirée à GND. L'Arduino fait la même
chose en **drain ouvert** :

- contact fermé → broche en `OUTPUT LOW`
- contact ouvert → broche en `INPUT` (haute impédance, **sans** pull-up)

L'Uno ne sort donc jamais de 5 V vers le MCU 3 V : pas besoin de convertisseur
de niveau.

## Schéma

```
         ARDUINO UNO                              TELECOMMANDE YEELIGHT
       +-------------+                         +--------------------------+
       |             |        R1 1k            |   EC1 (encodeur)         |
       |         D2  |-------/\/\/\------------|-> pad A                  |
       |             |        R2 1k            |                          |
       |         D3  |-------/\/\/\------------|-> pad B                  |
       |             |        R3 1k            |                          |
       |         D4  |-------/\/\/\------------|-> pad D ou E (celui a 3V)|
       |             |                         |                          |
       |        GND  |-------------------------|-> pad commun (C) / BAT-  |
       |             |                         |                          |
       |       3V3   |- - - - - - - - - - - - -|-> BAT+  (option, piles   |
       |             |                         |          retirees)       |
       +-------------+                         +--------------------------+
```

- Les résistances de 1 kΩ en série sont une protection (court-circuit, erreur de
  câblage). Avec les pull-ups internes du MCU (dizaines de kΩ), le niveau bas
  reste à quelques dizaines de mV : aucun souci.
- **GND commun obligatoire** entre l'Uno et la télécommande.

### Alimentation : deux options

1. **Recommandé** : retirer les piles et alimenter la télécommande par le
   **3V3 de l'Uno** sur BAT+ (GND sur BAT-). Le TLSR8250 consomme quelques mA en
   BLE, la sortie 3V3 de l'Uno fournit ~50 mA. Avantage : la télécommande n'est
   jamais alimentée quand l'Uno est éteint (sinon le MCU pourrait alimenter l'Uno
   à travers les diodes de protection de ses broches).
2. Garder les piles : relier seulement les GND, et ne jamais laisser l'Uno
   débranché quand la télécommande est sous tension.

### Encodeur d'origine : le laisser ou le dessouder ?

Mesuré : l'encodeur **alterne** d'un cran à l'autre entre « A et B fermés sur C »
et « A et B ouverts » (type 15 impulsions / 30 crans). Un cran = une
demi-séquence de quadrature (mode par défaut du sketch, commande `m` pour changer).

On peut le laisser en place et souder les fils sur ses pads, **à condition qu'il
soit posé sur un cran où A et B sont ouverts** (vérifiable au multimètre : A et
B à ~3 V). Si un contact reste fermé au repos, l'Arduino ne peut plus relâcher
la ligne → dans ce cas, tourner d'un cran, ou dessouder l'encodeur (le plus
propre si la télécommande devient « Arduino-only »).

## Utilisation

1. Téléverser `yeelight_remote.ino` sur l'Uno.
2. Ouvrir le moniteur série (Arduino IDE, PuTTY, `screen /dev/ttyACM0 115200`
   sous Linux…) à **115200 bauds**, fin de ligne « Nouvelle ligne ».

| Commande    | Effet                                               |
|-------------|-----------------------------------------------------|
| `p`         | clic court → on/off                                 |
| `+5` / `-5` | luminosité, 5 crans dans un sens / dans l'autre     |
| `t+3`/`t-3` | température de couleur (bouton maintenu + rotation) |
| `d 10`      | phase de quadrature à 10 ms (si des crans sont ratés)|
| `inv`       | inverse le sens si `+` baisse au lieu de monter     |
| `m`         | bascule demi-séquence / séquence complète par cran  |
| `max`/`min` | luminosité au maximum / au minimum                  |
| `b 50`      | luminosité à 50 % (repart de la butée basse)        |
| `froid`/`chaud` | température la plus froide / la plus chaude     |
| `c 30`      | température à 30 % (0 = chaud, 100 = froid)         |

Calibration mesurée : 16 crans pour toute la plage de luminosité, 16 crans pour
toute la plage de température (`BRI_STEPS`, `TEMP_STEPS` dans le sketch).
| `h`         | aide                                                |

### Réglages si ça ne réagit pas bien

- Crans ignorés → augmenter `d` (le MCU échantillonne peut‑être lentement,
  surtout s'il est en veille : le premier cran peut servir à le réveiller).
- Un cran envoie 2 pas, ou 1 cran sur 2 est perdu → l'encodeur d'origine est
  peut‑être de type « 1 impulsion = 2 crans » ; il suffit alors de faire des
  demi-séquences (fermer A+B puis relâcher, ou l'inverse) — à adapter dans
  `oneDetent()`.
- Sens inversé → `inv`.

### Piloter depuis un script Python (PC)

```python
import serial, time
s = serial.Serial("COM3", 115200, timeout=1)   # /dev/ttyACM0 sous Linux
time.sleep(2)                                   # l'Uno reboote à l'ouverture
s.write(b"p\n"); print(s.readline())
s.write(b"+10\n"); print(s.readline())
```
