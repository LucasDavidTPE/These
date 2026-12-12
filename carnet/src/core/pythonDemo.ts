/**
 * The Python script of the demonstration (?demo): a master curve of |E*| from a small table of
 * complex modulus measurements (time–temperature superposition, WLF), and the Cole–Cole plane.
 * numpy and matplotlib only; runs unchanged in VS Code.
 */
export const DEMO_SCRIPT_PATH = "campagnes/serie-a/scripts/courbe_maitresse.py";

export const DEMO_SCRIPT = `"""Courbe maîtresse de |E*| — campagne « Série A » (démonstration)."""

# --- Carnet : trouve l'outil à la racine du dépôt (ne pas modifier) ---
import sys, pathlib
sys.path.insert(0, str(next(p for p in pathlib.Path(__file__).resolve().parents if (p / ".carnet.json").exists())))
import carnet
# -----------------------------------------------------------------------

import numpy as np
import matplotlib.pyplot as plt

# Module complexe mesuré : température (°C), fréquence (Hz), |E*| (MPa), angle de phase (°).
# (Sur une vraie campagne : chemin = carnet.donnees("essais:serie-a/module.csv"), puis pandas.)
mesures = np.array([
    (-10,  1, 26423,  6.3), (-10,  3, 27745,  5.3), (-10, 10, 29718,  3.9), (-10, 30, 32067,  3.4),
    (  0,  1, 18500, 11.1), (  0,  3, 21205,  9.1), (  0, 10, 23477,  7.2), (  0, 30, 25173,  6.3),
    ( 10,  1, 10206, 18.6), ( 10,  3, 12542, 16.0), ( 10, 10, 15529, 13.2), ( 10, 30, 18033, 10.7),
    ( 20,  1,  4200, 31.3), ( 20,  3,  6062, 26.6), ( 20, 10,  8266, 21.7), ( 20, 30, 10574, 18.0),
    ( 30,  1,  1208, 41.3), ( 30,  3,  1945, 38.2), ( 30, 10,  3282, 33.6), ( 30, 30,  4852, 29.8),
    ( 40,  1,   327, 43.9), ( 40,  3,   555, 43.5), ( 40, 10,   990, 41.9), ( 40, 30,  1641, 39.6),
])
T, f, E, phi = mesures.T

# Principe d'équivalence temps-température : loi WLF à la température de référence.
T_REF, C1, C2 = 15.0, 30.0, 210.0
log_aT = -C1 * (T - T_REF) / (C2 + T - T_REF)
f_reduite = f * 10**log_aT

# Modèle 2S2P1D (paramètres calés à la main) pour la courbe continue.
E0, Einf, k, h, delta, beta, tau = 50, 38000, 0.20, 0.55, 2.3, 300, 0.05
def module_2s2p1d(freq):
    x = 1j * 2 * np.pi * freq * tau
    return E0 + (Einf - E0) / (1 + delta * x**-k + x**-h + (beta * x)**-1)

fr = np.logspace(-6, 6, 300)
modele = module_2s2p1d(fr)

fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10, 4), constrained_layout=True)
for t in np.unique(T):
    sel = T == t
    ax1.loglog(f[sel], E[sel], "o-", ms=4, label=f"{t:.0f} °C")
    ax2.loglog(f_reduite[sel], E[sel], "o", ms=4)
ax2.loglog(fr, np.abs(modele), "k-", lw=1, label="2S2P1D")
ax1.set(xlabel="Fréquence (Hz)", ylabel="|E*| (MPa)", title="Isothermes")
ax2.set(xlabel=f"Fréquence réduite à {T_REF:.0f} °C (Hz)", title="Courbe maîtresse")
ax1.legend(fontsize=8, ncol=2)
ax2.legend(fontsize=8)
for ax in (ax1, ax2):
    ax.grid(True, which="both", alpha=0.3)

print(f"{len(E)} mesures, {len(np.unique(T))} températures")
print(f"log aT de {log_aT.min():.2f} à {log_aT.max():.2f}")

# La figure va dans la galerie de la campagne, avec ce script et la date :
carnet.figure(fig, "courbe-maitresse", titre=f"Courbe maîtresse de |E*| à {T_REF:.0f} °C")

# Une deuxième figure, seulement montrée (« Enregistrer la figure » pour la garder) :
fig2, ax = plt.subplots(figsize=(5, 4), constrained_layout=True)
E1, E2 = E * np.cos(np.radians(phi)), E * np.sin(np.radians(phi))
ax.plot(E1, E2, "o", ms=4, label="mesures")
ax.plot(modele.real, modele.imag, "k-", lw=1, label="2S2P1D")
ax.set(xlabel="E1 (MPa)", ylabel="E2 (MPa)", title="Plan Cole-Cole")
ax.legend(fontsize=8)
plt.show()

carnet.envoyer()
`;

/** A small drawing standing for the figure the script makes (before it is run once). */
export const DEMO_FIGURE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 300" font-family="sans-serif" font-size="12">
<rect width="460" height="300" fill="#fff"/>
<path d="M60 20V250H430" fill="none" stroke="#333"/>
<path d="M70 236C150 226 200 190 245 140S340 52 420 36" fill="none" stroke="#111" stroke-width="1.5"/>
<g fill="#1f77b4"><circle cx="330" cy="62" r="3.5"/><circle cx="350" cy="55" r="3.5"/><circle cx="372" cy="48" r="3.5"/></g>
<g fill="#ff7f0e"><circle cx="262" cy="118" r="3.5"/><circle cx="282" cy="100" r="3.5"/><circle cx="300" cy="86" r="3.5"/></g>
<g fill="#2ca02c"><circle cx="190" cy="186" r="3.5"/><circle cx="210" cy="170" r="3.5"/><circle cx="230" cy="153" r="3.5"/></g>
<g fill="#d62728"><circle cx="110" cy="226" r="3.5"/><circle cx="130" cy="218" r="3.5"/><circle cx="152" cy="208" r="3.5"/></g>
<text x="245" y="280" text-anchor="middle">Fréquence réduite à 15 °C (Hz)</text>
<text x="20" y="140" transform="rotate(-90 20 140)" text-anchor="middle">|E*| (MPa)</text>
</svg>
`;
