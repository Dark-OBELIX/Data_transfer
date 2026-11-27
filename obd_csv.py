"""Enregistre les données OBD-II du véhicule dans un CSV. Script autonome : seule la
bibliothèque python-obd est nécessaire (pip install obd).

Même fonctionnement que le thread voiture du serveur (COMMON/threads/thread_voiture.py) :
connexion python-obd, lecture des commandes toutes les INTERVALLE secondes, valeur numérique
sans unité, "vide" pour une grandeur non fournie, reconnexion automatique si l'adaptateur
ne répond pas ou se déconnecte.

Usage (adaptateur branché, contact mis) :
    python obd_csv.py                         # obd_AAAAMMJJ_HHMMSS.csv dans le dossier courant
    python obd_csv.py -o essai.csv -p /dev/ttyUSB1 -i 1
Ctrl+C pour arrêter.

Colonnes : timestamp (secondes Unix), heure (hh:mm:ss.ms), puis une colonne par commande.
"""
import argparse
import csv
import os
import time
from datetime import datetime

import obd

# ===== RÉGLAGES (modifiables ici ou en ligne de commande) =====
PORT = "/dev/ttyUSB0"     # port série de l'adaptateur USB-OBD
BAUDRATE = None           # None = auto-détection
INTERVALLE = 0.5          # secondes entre deux lectures
RECONNEXION = 5           # secondes avant une nouvelle tentative de connexion
COMMANDES = [             # noms python-obd, dans l'ordre des colonnes
    "RPM",
    "SPEED",
    "COOLANT_TEMP",
    "THROTTLE_POS",
    "ENGINE_LOAD",
    "FUEL_LEVEL",
    "INTAKE_TEMP",
]


def log(msg):
    print(f"{datetime.now().strftime('%H:%M:%S')} {msg}", flush=True)


def heure(timestamp):
    """hh:mm:ss.ms à partir d'un epoch float."""
    return datetime.fromtimestamp(timestamp).strftime("%H:%M:%S") + f".{int(timestamp % 1 * 1000):03d}"


def connecter(port, baudrate):
    """Tente une connexion à l'adaptateur OBD. Retourne None en cas d'échec."""
    try:
        connexion = obd.OBD(portstr=port, baudrate=baudrate) if port else obd.OBD()
        if connexion.is_connected():
            log(f"[V][CONNEXION] OK - protocole: {connexion.protocol_name()}")
            return connexion
        log("[V][CONNEXION] Échec - capteur non connecté")
    except Exception as e:
        log(f"[V][CONNEXION] Erreur: {e}")
    return None


def resoudre_commandes(noms):
    """Convertit les noms (ex. 'RPM') en commandes python-obd ; un nom inconnu est ignoré."""
    commandes = []
    for nom in noms:
        cmd = getattr(obd.commands, nom, None)
        if cmd is not None:
            commandes.append((nom, cmd))
        else:
            log(f"[V][CONFIG] Commande inconnue ignorée: {nom}")
    return commandes


def lire(connexion, commandes):
    """Une lecture de toutes les commandes : valeur sans unité, ou 'vide'."""
    champs = []
    for _, commande in commandes:
        if not connexion.supports(commande):
            champs.append("vide")
            continue
        reponse = connexion.query(commande)
        if reponse.is_null():
            champs.append("vide")
        else:
            # .value peut être une grandeur Pint (valeur + unité) : on garde la valeur
            champs.append(str(getattr(reponse.value, "magnitude", reponse.value)))
    return champs


def main():
    parser = argparse.ArgumentParser(description="Enregistre les données OBD-II dans un CSV.")
    parser.add_argument("-o", "--sortie", help="fichier CSV (défaut : obd_<date>.csv)")
    parser.add_argument("-p", "--port", default=PORT, help=f"port de l'adaptateur (défaut : {PORT})")
    parser.add_argument("-i", "--intervalle", type=float, default=INTERVALLE,
                        help=f"secondes entre deux lectures (défaut : {INTERVALLE})")
    args = parser.parse_args()

    sortie = args.sortie or f"obd_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
    commandes = resoudre_commandes(COMMANDES)
    nouveau = not os.path.isfile(sortie)
    connexion = None
    lignes = 0

    with open(sortie, "a", encoding="utf-8", newline="") as fichier:
        ecrivain = csv.writer(fichier)
        if nouveau:
            ecrivain.writerow(["timestamp", "heure"] + [nom for nom, _ in commandes])
        log(f"[OBD_CSV] Enregistrement dans {os.path.abspath(sortie)} - Ctrl+C pour arrêter")

        try:
            while True:
                # --- (Re)connexion si nécessaire ---
                if connexion is None or not connexion.is_connected():
                    connexion = connecter(args.port, BAUDRATE)
                    if connexion is None:
                        time.sleep(RECONNEXION)
                        continue

                # --- Lecture ---
                try:
                    champs = lire(connexion, commandes)
                    maintenant = time.time()  # comme le thread voiture : heure de fin de lecture
                except Exception as e:
                    log(f"[V][ERREUR] Lecture échouée: {e} - tentative de reconnexion")
                    connexion = None
                    time.sleep(RECONNEXION)
                    continue

                ecrivain.writerow([maintenant, heure(maintenant)] + champs)
                fichier.flush()  # rien de perdu en cas de coupure d'alimentation
                lignes += 1
                time.sleep(args.intervalle)

        except KeyboardInterrupt:
            log("[OBD_CSV] Arrêt demandé")
        finally:
            if connexion is not None and connexion.is_connected():
                connexion.close()
            log(f"[OBD_CSV] {lignes} lignes écrites dans {os.path.abspath(sortie)}")


if __name__ == "__main__":
    main()
