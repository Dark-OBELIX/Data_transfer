"""Enregistre les données OBD-II du véhicule dans un CSV, sans le reste du serveur d'acquisition.

Réutilise le thread voiture du serveur (COMMON/threads/thread_voiture.py) : même connexion
python-obd, mêmes commandes (OBD_COMMANDES de COMMON/config.py), même cadence, même
reconnexion automatique, et "vide" pour une grandeur non fournie.

Usage (sur le Raspberry Pi, adaptateur branché, contact mis) :
    python utils/obd_csv.py                       # Records/obd_AAAAMMJJ_HHMMSS.csv
    python utils/obd_csv.py -o essai.csv -p /dev/ttyUSB1 -i 1
Ctrl+C pour arrêter : les dernières lectures sont écrites avant de quitter.

Colonnes : timestamp (secondes Unix, heure du Pi), heure (hh:mm:ss.ms), puis une colonne
par commande OBD, valeur numérique sans unité (unités : section 12.3 de la doc).
"""
import argparse
import collections
import csv
import os
import queue
import sys
import threading
import time
from datetime import datetime

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RACINE)

from COMMON.config import (BAUDRATE_OBD, DOSSIER_ENREGISTREMENT, OBD_COMMANDES,  # noqa: E402
                           OBD_INTERVALLE, OBD_RECONNECT_DELAY, PORT_OBD)
from COMMON.threads.thread_voiture import _resoudre_commandes, voiture_producer_thread  # noqa: E402


def log(msg):
    print(f"{datetime.now().strftime('%H:%M:%S')} {msg}", flush=True)


def heure(timestamp):
    """hh:mm:ss.ms à partir d'un epoch float."""
    return datetime.fromtimestamp(timestamp).strftime("%H:%M:%S") + f".{int(timestamp % 1 * 1000):03d}"


def ecrire(ecrivain, fichier, donnees):
    ecrivain.writerow([donnees["timestamp"], heure(donnees["timestamp"])] + donnees["raw"].split(","))
    fichier.flush()  # rien de perdu en cas de coupure d'alimentation


def main():
    parser = argparse.ArgumentParser(description="Enregistre les données OBD-II dans un CSV.")
    parser.add_argument("-o", "--sortie", help="fichier CSV (défaut : Records/obd_<date>.csv)")
    parser.add_argument("-p", "--port", default=PORT_OBD, help=f"port de l'adaptateur (défaut : {PORT_OBD})")
    parser.add_argument("-i", "--intervalle", type=float, default=OBD_INTERVALLE,
                        help=f"secondes entre deux lectures (défaut : {OBD_INTERVALLE})")
    args = parser.parse_args()

    sortie = args.sortie or os.path.join(DOSSIER_ENREGISTREMENT,
                                         f"obd_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv")
    os.makedirs(os.path.dirname(os.path.abspath(sortie)), exist_ok=True)

    # Mêmes colonnes que le thread : une commande inconnue est retirée de la trame
    colonnes = [nom for nom, _ in _resoudre_commandes(OBD_COMMANDES, log_fn=lambda _msg: None)]

    data_queues = collections.defaultdict(queue.Queue)
    stop_event = threading.Event()
    thread = threading.Thread(
        target=voiture_producer_thread,
        args=(data_queues, stop_event),
        kwargs={
            "serial_port": args.port,
            "baudrate": BAUDRATE_OBD,
            "commandes_noms": OBD_COMMANDES,
            "intervalle": args.intervalle,
            "reconnect_delay": OBD_RECONNECT_DELAY,
            "log_fn": log,
        },
        name="Producer-VOITURE",
        daemon=True,
    )

    nouveau = not os.path.isfile(sortie)
    with open(sortie, "a", encoding="utf-8", newline="") as fichier:
        ecrivain = csv.writer(fichier)
        if nouveau:
            ecrivain.writerow(["timestamp", "heure"] + colonnes)
        log(f"[OBD_CSV] Enregistrement dans {sortie} ({', '.join(colonnes)}) - Ctrl+C pour arrêter")

        thread.start()
        lignes = 0
        try:
            while True:
                try:
                    ecrire(ecrivain, fichier, data_queues["V"].get(timeout=1))
                    lignes += 1
                except queue.Empty:
                    pass
        except KeyboardInterrupt:
            log("[OBD_CSV] Arrêt demandé...")
            stop_event.set()
            thread.join(timeout=OBD_RECONNECT_DELAY + 5)
            while not data_queues["V"].empty():
                ecrire(ecrivain, fichier, data_queues["V"].get_nowait())
                lignes += 1
        log(f"[OBD_CSV] {lignes} lignes écrites dans {sortie}")


if __name__ == "__main__":
    main()
