const ordinateur = document.getElementById("ordinateur");
const barreTitreOrdinateur = document.getElementById("ordi-barre-titre");
let glissementOrdinateur = null;
let minuterieFermetureOrdinateur = null;

function ouvrirOrdinateur() {
  if (minuterieFermetureOrdinateur) {
    clearTimeout(minuterieFermetureOrdinateur);
    minuterieFermetureOrdinateur = null;
  }
  glissementOrdinateur = null;
  ordinateur.classList.remove("ordinateur-glissement-actif");
  ordinateur.style.removeProperty("--ordinateur-decalage-y");
  ordinateur.classList.remove("cache");
  ordinateur.classList.remove("ordi-skills");
  afficherEcranOrdi("accueil");
}

function fermerOrdinateur() {
  glissementOrdinateur = null;
  ordinateur.classList.remove("ordinateur-glissement-actif");
  ordinateur.style.setProperty("--ordinateur-decalage-y", Math.max(
    window.innerHeight,
    ordinateur.offsetHeight
  ) + "px");
  if (typeof fermerDetailSkill === "function") fermerDetailSkill();
  if (minuterieFermetureOrdinateur) clearTimeout(minuterieFermetureOrdinateur);
  minuterieFermetureOrdinateur = setTimeout(function() {
    ordinateur.classList.add("cache");
    ordinateur.style.removeProperty("--ordinateur-decalage-y");
    minuterieFermetureOrdinateur = null;
  }, 220);
}

barreTitreOrdinateur.addEventListener("pointerdown", function(evenement) {
  if (evenement.button !== 0 || glissementOrdinateur) return;
  evenement.preventDefault();
  glissementOrdinateur = {
    pointerId: evenement.pointerId,
    debutX: evenement.clientX,
    debutY: evenement.clientY
  };
  ordinateur.classList.add("ordinateur-glissement-actif");
  barreTitreOrdinateur.setPointerCapture(evenement.pointerId);
});

barreTitreOrdinateur.addEventListener("pointermove", function(evenement) {
  if (!glissementOrdinateur || evenement.pointerId !== glissementOrdinateur.pointerId) return;
  const decalageY = Math.max(0, evenement.clientY - glissementOrdinateur.debutY);
  ordinateur.style.setProperty("--ordinateur-decalage-y", decalageY + "px");
});

function terminerGlissementOrdinateur(evenement) {
  if (!glissementOrdinateur || evenement.pointerId !== glissementOrdinateur.pointerId) return;
  const distanceY = evenement.clientY - glissementOrdinateur.debutY;
  const distanceX = Math.abs(evenement.clientX - glissementOrdinateur.debutX);
  glissementOrdinateur = null;
  ordinateur.classList.remove("ordinateur-glissement-actif");
  if (distanceY >= 90 && distanceY > distanceX * 1.2) {
    fermerOrdinateur();
  } else {
    ordinateur.style.removeProperty("--ordinateur-decalage-y");
  }
}

barreTitreOrdinateur.addEventListener("pointerup", terminerGlissementOrdinateur);
barreTitreOrdinateur.addEventListener("pointercancel", function() {
  glissementOrdinateur = null;
  ordinateur.classList.remove("ordinateur-glissement-actif");
  ordinateur.style.removeProperty("--ordinateur-decalage-y");
});

document.addEventListener("keydown", function(evenement) {
  if (evenement.key === "Escape" && !ordinateur.classList.contains("cache")) {
    fermerOrdinateur();
  }
});

function afficherEcranOrdi(nom) {
  document.querySelectorAll(".ecran-ordi").forEach(function(e) { e.classList.add("cache"); });
  document.getElementById("ordi-" + nom).classList.remove("cache");
  ordinateur.classList.toggle("ordi-skills", nom === "arbre");
  if (nom !== "arbre" && typeof fermerDetailSkill === "function") fermerDetailSkill();
  if (nom === "profil" && typeof afficherProfil === "function") afficherProfil();
  if (nom === "arbre" && typeof afficherArbre === "function") afficherArbre();
  if (nom === "stats" && typeof afficherStats === "function") afficherStats();
  if (nom === "boutique" && typeof afficherBoutique === "function") afficherBoutique();
  if (nom === "parametres" && typeof afficherParametres === "function") afficherParametres();
}

// Appelée quand la progression change : redessine l'écran actuellement ouvert
function rafraichirOrdinateur() {
  const visible = document.querySelector(".ecran-ordi:not(.cache)");
  if (!visible) return;
  if (visible.id === "ordi-arbre" && typeof afficherArbre === "function") afficherArbre();
  if (visible.id === "ordi-boutique" && typeof afficherBoutique === "function") afficherBoutique();
  if (visible.id === "ordi-profil" && typeof afficherProfil === "function") afficherProfil();
  if (visible.id === "ordi-stats" && typeof afficherStats === "function") afficherStats();
  if (visible.id === "ordi-parametres" && typeof afficherParametres === "function") afficherParametres();
}