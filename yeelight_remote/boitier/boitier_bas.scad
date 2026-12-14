// Boitier (partie basse) : Arduino Uno + telecommande Yeelight.
// Disposition (photo IMG_8202) : telecommande au-dessus de l'Uno, cote
// connecteur DIGITAL, decalee vers les broches 2-4 ; USB et jack a gauche.
// Tout est parametrique : ajuste les cotes marquees "A MESURER".
// Unites : mm. Origine = coin interieur avant gauche du boitier.

$fn = 64;

/* [Parois] */
wall        = 2.4;   // epaisseur des parois
floor_t     = 2.0;   // epaisseur du fond
box_h       = 45;    // hauteur totale de la partie basse (hors couvercle)
corner_r    = 4;     // rayon des angles exterieurs
gap         = 4;     // jeu entre composants et parois
uno_remote_gap = 12; // espace entre le bord DIGITAL de l'Uno et la telecommande

/* [Arduino Uno] */
uno_l       = 68.6;  // longueur du PCB (cote USB/jack = x mini)
uno_w       = 53.3;  // largeur du PCB
uno_pcb_t   = 1.6;
standoff_h  = 5;     // hauteur des entretoises sous l'Uno
standoff_d  = 6;
screw_hole  = 2.6;   // pour vis M3 autotaraudeuse (2.6) ; 3.2 pour vis + ecrou
// trous de fixation officiels de l'Uno (origine = coin cote USB/jack, bord bas)
uno_holes   = [[13.97, 2.54], [15.24, 50.8], [66.04, 7.62], [66.04, 35.56]];

// decoupes dans la paroi gauche (x = 0), coordonnees en y sur le PCB
usb_y       = 38.1;  // centre de la prise USB-B
usb_w       = 13;    // largeur de la fenetre
usb_h       = 12;    // hauteur de la fenetre
jack_y      = 7.6;   // centre du jack d'alimentation
jack_w      = 10;
jack_h      = 12;

/* [Telecommande Yeelight] */
remote_d    = 55;    // A MESURER : diametre exterieur du boitier rond noir
                     // (estime a ~54-56 mm d'apres la photo)
remote_off_x = 48;   // centre de la telecommande, mesure depuis le bord
                     // USB/jack de l'Uno (photo : ~48 mm, vers les broches 2-4)
wire_slot_a = -60;   // angle de la fente a fils (0 = droite, -90 = vers l'Uno)
remote_clr  = 0.4;   // jeu radial dans le berceau
cradle_h    = 8;     // hauteur du berceau qui tient la telecommande
cradle_t    = 2;     // epaisseur de l'anneau du berceau
// encoches du boitier rond (haut/bas sur ta photo), entraxe mesure dans le
// couvercle de l'ancien projet : 50 mm
// Fixation : 2 vis M3 verticales a travers les encoches du boitier rond
// (comme dans le couvercle de l'ancien projet, entraxe 50 mm), vissees dans
// un socle plein sous la telecommande.
notch_pitch = 50;    // A VERIFIER : entraxe des 2 encoches/trous de vis
pad_h       = 5;     // epaisseur du socle sous la telecommande
screw_pilot = 2.6;   // avant-trou M3 autotaraudeuse (3.2 + ecrou sinon)

/* [Couvercle] */
lid_boss_d  = 7;     // bossages d'angle pour visser le futur couvercle
lid_hole    = 2.6;

// ---------------------------------------------------------------- calculs
remote_area = remote_d + 2 * (remote_clr + cradle_t);
uno_x = gap;
uno_y = gap;
remote_cx = uno_x + remote_off_x;
remote_cy = uno_y + uno_w + uno_remote_gap + remote_area / 2;

in_l = max(uno_x + uno_l + gap, remote_cx + remote_area / 2 + gap,
           remote_area + 2 * gap);                       // interieur en x
in_w = remote_cy + remote_area / 2 + gap;                // interieur en y

pcb_top_z = floor_t + standoff_h + uno_pcb_t;  // dessus du PCB de l'Uno

echo(str("Interieur : ", in_l, " x ", in_w, " mm ; exterieur : ",
         in_l + 2*wall, " x ", in_w + 2*wall, " x ", box_h, " mm"));

// ---------------------------------------------------------------- modules
module rounded_box(l, w, h, r) {
    hull() for (x = [r, l - r], y = [r, w - r])
        translate([x, y, 0]) cylinder(r = r, h = h);
}

module shell() {
    difference() {
        translate([-wall, -wall, 0])
            rounded_box(in_l + 2*wall, in_w + 2*wall, box_h, corner_r);
        translate([0, 0, floor_t])
            rounded_box(in_l, in_w, box_h, max(corner_r - wall, 0.5));
    }
}

module uno_standoffs() {
    for (p = uno_holes)
        translate([uno_x + p[0], uno_y + p[1], 0])
            difference() {
                cylinder(d = standoff_d, h = floor_t + standoff_h);
                translate([0, 0, floor_t * 0.5])
                    cylinder(d = screw_hole, h = standoff_h + floor_t);
            }
}

module uno_cutouts() {
    // fenetres USB-B et jack dans la paroi gauche, a partir du dessus du PCB
    for (c = [[usb_y, usb_w, usb_h], [jack_y, jack_w, jack_h]])
        translate([-wall - 1, uno_y + c[0] - c[1]/2, pcb_top_z - 1])
            cube([wall + 2, c[1], c[2] + 1]);
}

module remote_cradle() {
    base = floor_t + pad_h;            // la telecommande repose ici
    translate([remote_cx, remote_cy, 0]) {
        difference() {
            cylinder(d = remote_area, h = base + cradle_h);
            translate([0, 0, base])
                cylinder(d = remote_d + 2*remote_clr, h = cradle_h + 1);
            // fente pour faire passer les fils vers les broches 2-4 de l'Uno
            rotate([0, 0, wire_slot_a])
                translate([remote_area/2 - cradle_t - remote_clr - 1, -6, base])
                    cube([cradle_t + remote_clr + 2, 12, cradle_h + 1]);
            // trou au fond pour pousser la telecommande et la sortir
            cylinder(d = 15, h = 3 * base, center = true);
            // avant-trous des 2 vis de fixation (encoches haut/bas)
            for (s = [-1, 1])
                translate([0, s * notch_pitch / 2, floor_t * 0.5])
                    cylinder(d = screw_pilot, h = base);
        }
    }
}

module lid_bosses() {
    o = lid_boss_d/2 - 0.5;   // legerement noye dans les parois
    for (x = [o, in_l - o], y = [o, in_w - o])
        translate([x, y, 0])
            difference() {
                cylinder(d = lid_boss_d, h = box_h);
                translate([0, 0, box_h - 10]) cylinder(d = lid_hole, h = 11);
            }
}

// ---------------------------------------------------------------- assemblage
difference() {
    union() {
        shell();
        uno_standoffs();
        remote_cradle();
        lid_bosses();
    }
    uno_cutouts();
}

// Apercu des composants (F5 uniquement, n'apparait pas dans l'export STL)
%translate([uno_x, uno_y, floor_t + standoff_h]) cube([uno_l, uno_w, uno_pcb_t]);
%translate([remote_cx, remote_cy, floor_t + pad_h]) cylinder(d = remote_d, h = 20);
