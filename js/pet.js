const BAISSE_FAIM_PAR_HEURE = 4;
const BAISSE_ENERGIE_PAR_HEURE = 2;
const BAISSE_AMITIE_PAR_HEURE = 1 / 6;
const COOLDOWN_GAMELLE_MS = 60 * 60 * 1000;
const COOLDOWN_CARESSER_MS = 30 * 60 * 1000;
const MAX_REMPLISSAGES_PAR_JOUR = 3;
const MAX_PARTIES_PAR_JOUR = 5;
const GAIN_CARESSER = 20;
const CHANCE_BONUS = 0.2;
const DUREE_BONUS_MS = 60 * 60 * 1000;
const DELAI_TIRAGE_BONUS_MS = 60 * 60 * 1000;
const PRIX_REPAS_PET = 5;
const XP_PET = { queteSkill: 50, quete: 30, tache: 20, nourrir: 5, jouer: 5 };
const DELAI_MORT_FAIM_MS = 7 * 24 * 60 * 60 * 1000;
const DELAI_AVERTISSEMENT_MORT_MS = 24 * 60 * 60 * 1000;
const CHANCE_TROUVAILLE_PET = 0.22;
const SOUVENIRS_PET = [
  { id: "plume", nom: "Plume colorée", symbole: "🪶" },
  { id: "coquillage", nom: "Petit coquillage", symbole: "🐚" },
  { id: "gland", nom: "Gland porte-bonheur", symbole: "🌰" },
  { id: "etoile", nom: "Étoile brillante", symbole: "⭐" },
  { id: "bouton", nom: "Bouton mystérieux", symbole: "🔘" },
  { id: "cristal", nom: "Cristal de poche", symbole: "💎" }
];

const etatInitialPet = {
  faim: 100,
  energie: 100,
  amitie: 0,
  xp: 0,
  jourDressage: null,
  entrainementsAujourdhui: 0,
  reussitesDressage: 0,
  serieDressage: 0,
  meilleureSerieDressage: 0,
  souvenirs: [],
  dernierSouvenir: null,
  faimAZeroDepuis: null,
  dernierAvertissementFaim: null,
  partiesJouees: 0,
  jourJeu: null,
  repasDisponibles: 0,
  remplissagesGamelle: 0,
  jourGamelle: null,
  derniereMaj: new Date().toISOString(),
  prochaineGamelle: null,
  prochainCaresser: null,
  dernierTirageBonus: null
};

let pet = Object.assign({}, etatInitialPet, lireStockage("pet", {}));
pet.xp = Number.isSafeInteger(Number(pet.xp)) && Number(pet.xp) >= 0
  ? Number(pet.xp)
  : 0;
["entrainementsAujourdhui", "reussitesDressage", "serieDressage", "meilleureSerieDressage"]
  .forEach(function(cle) {
    pet[cle] = Number.isSafeInteger(Number(pet[cle])) && Number(pet[cle]) >= 0
      ? Number(pet[cle])
      : 0;
  });
pet.souvenirs = Array.isArray(pet.souvenirs)
  ? Array.from(new Set(pet.souvenirs.filter(function(id) {
    return SOUVENIRS_PET.some(function(souvenir) { return souvenir.id === id; });
  })))
  : [];
if (pet.souvenirs.indexOf(pet.dernierSouvenir) === -1) {
  pet.dernierSouvenir = null;
}
delete pet.proprete;
delete pet.prochainNourrir;
delete pet.prochainLaver;

function sauvegarderPet() {
  ecrireStockage("pet", JSON.stringify(pet));
}

function ajouterXpPet(categorie) {
  const gain = XP_PET[categorie];
  if (!gain) return;
  pet.xp += gain;
  sauvegarderPet();
  afficherPet();
}

function progressionXpPet() {
  let niveau = 1;
  let xpRestant = pet.xp;
  let xpPourNiveauSuivant = 100;
  while (xpRestant >= xpPourNiveauSuivant) {
    xpRestant -= xpPourNiveauSuivant;
    niveau += 1;
    xpPourNiveauSuivant = 100 + (niveau - 1) * 25;
  }
  return {
    niveau: niveau,
    xp: xpRestant,
    xpPourNiveauSuivant: xpPourNiveauSuivant
  };
}

function dateLocale() {
  const maintenant = new Date();
  return [
    maintenant.getFullYear(),
    String(maintenant.getMonth() + 1).padStart(2, "0"),
    String(maintenant.getDate()).padStart(2, "0")
  ].join("-");
}

const MAX_ENTRAINEMENTS_PAR_JOUR = 3;
const TOURS_PET = [
  { nom: "Assis", seuil: 1 },
  { nom: "Tourne", seuil: 3 },
  { nom: "Donne la patte", seuil: 6 },
  { nom: "Pirouette", seuil: 10 }
];
const MOUVEMENTS_DRESSAGE = [
  { nom: "Patte", symbole: "🐾" },
  { nom: "Tourne", symbole: "🌀" },
  { nom: "Hop", symbole: "✨" }
];
let sessionDressage = 0;
let minuterieDressage = null;
let etatPartieDressage = null;
let dialogueDressage = null;

function reinitialiserCompteurDressage() {
  const aujourdHui = dateLocale();
  if (pet.jourDressage !== aujourdHui) {
    pet.jourDressage = aujourdHui;
    pet.entrainementsAujourdhui = 0;
    sauvegarderPet();
  }
}

function toursDebloques() {
  return TOURS_PET.filter(function(tour) {
    return pet.reussitesDressage >= tour.seuil;
  });
}

function trouverSouvenirPet() {
  const disponibles = SOUVENIRS_PET.filter(function(souvenir) {
    return pet.souvenirs.indexOf(souvenir.id) === -1;
  });
  if (!disponibles.length || Math.random() >= CHANCE_TROUVAILLE_PET) return null;
  const trouvaille = disponibles[Math.floor(Math.random() * disponibles.length)];
  pet.souvenirs.push(trouvaille.id);
  pet.dernierSouvenir = trouvaille.id;
  return trouvaille;
}

function annulerPartieDressage() {
  sessionDressage += 1;
  if (minuterieDressage) clearTimeout(minuterieDressage);
  minuterieDressage = null;
  etatPartieDressage = null;
}

function ouvrirDressage() {
  if (!dialogueDressage || dialogueDressage.open) return;
  reinitialiserCompteurDressage();
  dialogueDressage.showModal();
  demarrerPartieDressage();
}

function demarrerPartieDressage() {
  if (!dialogueDressage) return;
  reinitialiserCompteurDressage();
  const message = dialogueDressage.querySelector("#pet-dressage-message");
  const suite = dialogueDressage.querySelector("#pet-dressage-suite");
  const progression = dialogueDressage.querySelector("#pet-dressage-progression");
  const boutons = dialogueDressage.querySelectorAll(".pet-dressage-mouvement");
  const rejouer = dialogueDressage.querySelector("#pet-dressage-rejouer");
  annulerPartieDressage();
  rejouer.classList.add("cache");
  suite.classList.remove("pet-dressage-flash");
  if (pet.entrainementsAujourdhui >= MAX_ENTRAINEMENTS_PAR_JOUR) {
    message.textContent = "Les 3 entraînements du jour sont faits. Reviens demain !";
    suite.textContent = "🏅";
    progression.textContent = "Série record : " + pet.meilleureSerieDressage;
    boutons.forEach(function(bouton) { bouton.disabled = true; });
    return;
  }

  const longueur = Math.min(5, 2 + Math.floor(pet.reussitesDressage / 3));
  const sequence = Array.from({ length: longueur }, function() {
    return Math.floor(Math.random() * MOUVEMENTS_DRESSAGE.length);
  });
  const session = sessionDressage;
  etatPartieDressage = { sequence: sequence, index: 0, mode: "memorisation" };
  boutons.forEach(function(bouton) { bouton.disabled = true; });
  progression.textContent = "Entraînements : " + pet.entrainementsAujourdhui +
    "/" + MAX_ENTRAINEMENTS_PAR_JOUR + " · " + longueur + " mouvements";

  function montrerMouvement(index) {
    if (session !== sessionDressage || !etatPartieDressage) return;
    if (index >= sequence.length) {
      etatPartieDressage.mode = "reponse";
      suite.textContent = "À toi !";
      message.textContent = "Reproduis la suite dans le bon ordre.";
      boutons.forEach(function(bouton) { bouton.disabled = false; });
      return;
    }

    const mouvement = MOUVEMENTS_DRESSAGE[sequence[index]];
    message.textContent = "Mémorise la suite… " + (index + 1) + "/" + longueur;
    suite.textContent = mouvement.symbole;
    suite.setAttribute("aria-label", mouvement.nom);
    suite.classList.add("pet-dressage-flash");
    minuterieDressage = setTimeout(function() {
      suite.classList.remove("pet-dressage-flash");
      suite.textContent = "·";
      minuterieDressage = setTimeout(function() {
        montrerMouvement(index + 1);
      }, 180);
    }, 520);
  }

  montrerMouvement(0);
}

function repondreDressage(index) {
  if (!etatPartieDressage || etatPartieDressage.mode !== "reponse") return;
  const partie = etatPartieDressage;
  const message = dialogueDressage.querySelector("#pet-dressage-message");
  const suite = dialogueDressage.querySelector("#pet-dressage-suite");
  const progression = dialogueDressage.querySelector("#pet-dressage-progression");
  const boutons = dialogueDressage.querySelectorAll(".pet-dressage-mouvement");
  const rejouer = dialogueDressage.querySelector("#pet-dressage-rejouer");

  if (partie.sequence[partie.index] !== index) {
    pet.serieDressage = 0;
    sauvegarderPet();
    partie.mode = "terminee";
    message.textContent = "Oups, la suite était différente ! On retente ?";
    suite.textContent = "🐣";
    boutons.forEach(function(bouton) { bouton.disabled = true; });
    rejouer.classList.remove("cache");
    return;
  }

  partie.index += 1;
  progression.textContent = "Mouvements réussis : " + partie.index + "/" + partie.sequence.length;
  if (partie.index < partie.sequence.length) return;

  const anciensTours = toursDebloques().length;
  pet.entrainementsAujourdhui += 1;
  pet.reussitesDressage += 1;
  pet.serieDressage += 1;
  pet.meilleureSerieDressage = Math.max(pet.meilleureSerieDressage, pet.serieDressage);
  pet.amitie = Math.min(100, pet.amitie + 5);
  pet.xp += 15 + partie.sequence.length * 5;
  sauvegarderPet();
  afficherPet();
  partie.mode = "terminee";
  suite.textContent = "🎉";
  const toursNouveaux = toursDebloques().slice(anciensTours);
  message.textContent = toursNouveaux.length
    ? "Bravo ! Nouveau tour appris : " + toursNouveaux.map(function(tour) { return tour.nom; }).join(", ") + " !"
    : "Bravo ! +" + (15 + partie.sequence.length * 5) + " XP · +5 amitié";
  boutons.forEach(function(bouton) { bouton.disabled = true; });
  rejouer.classList.remove("cache");
}

function initialiserInterfaceDressage() {
  const bulle = document.getElementById("pet-info-bulle");
  dialogueDressage = document.getElementById("pet-dressage");
  if (!bulle || !dialogueDressage || dialogueDressage.dataset.initialise === "true") return;
  dialogueDressage.dataset.initialise = "true";

  const boutonOuverture = bulle.querySelector("#pet-dressage-lancer");
  boutonOuverture.addEventListener("click", function(evenement) {
    evenement.stopPropagation();
    ouvrirDressage();
  });
  bulle.addEventListener("click", function(evenement) {
    if (evenement.target.closest("button, summary")) evenement.stopPropagation();
  });
  dialogueDressage.addEventListener("click", function(evenement) {
    evenement.stopPropagation();
  });
  dialogueDressage.addEventListener("pointerdown", function(evenement) {
    evenement.stopPropagation();
  });
  dialogueDressage.querySelector("#pet-dressage-fermer").addEventListener("click", function() {
    dialogueDressage.close();
  });
  dialogueDressage.addEventListener("close", function() {
    annulerPartieDressage();
    boutonOuverture.focus();
  });
  dialogueDressage.querySelector("#pet-dressage-rejouer").addEventListener("click", demarrerPartieDressage);
  dialogueDressage.querySelectorAll(".pet-dressage-mouvement").forEach(function(bouton) {
    bouton.addEventListener("click", function() {
      repondreDressage(Number(bouton.dataset.mouvement));
    });
  });
}

function reinitialiserCompteurGamelle() {
  const aujourdHui = dateLocale();
  if (pet.jourGamelle !== aujourdHui) {
    pet.jourGamelle = aujourdHui;
    pet.remplissagesGamelle = 0;
  }
}

function reinitialiserCompteurJeu() {
  const aujourdHui = dateLocale();
  if (pet.jourJeu !== aujourdHui) {
    pet.jourJeu = aujourdHui;
    pet.partiesJouees = 0;
    sauvegarderPet();
  }
}

function peutJouerPet() {
  reinitialiserCompteurJeu();
  return pet.partiesJouees < MAX_PARTIES_PAR_JOUR;
}

function peutDormirPet() {
  return pet.energie < 80;
}

function peutAgir(dateProchaine) {
  return !dateProchaine || new Date(dateProchaine) <= new Date();
}

function minutesRestantes(dateProchaine) {
  return Math.max(0, Math.ceil((new Date(dateProchaine) - new Date()) / 60000));
}

function appliquerTempsEcoule() {
  const maintenant = new Date();
  const derniereMaj = new Date(pet.derniereMaj);
  const dureeEcouleeMs = Math.max(0, maintenant - derniereMaj);
  const faimAvantEcoulement = pet.faim;
  const heuresPassees = dureeEcouleeMs / (1000 * 60 * 60);
  pet.faim = Math.max(0, faimAvantEcoulement - heuresPassees * BAISSE_FAIM_PAR_HEURE);
  if (faimAvantEcoulement > 0 &&
      faimAvantEcoulement <= heuresPassees * BAISSE_FAIM_PAR_HEURE) {
    pet.faimAZeroDepuis = new Date(
      derniereMaj.getTime() + faimAvantEcoulement / BAISSE_FAIM_PAR_HEURE * 60 * 60 * 1000
    ).toISOString();
    pet.dernierAvertissementFaim = null;
  } else if (pet.faim > 0) {
    pet.faimAZeroDepuis = null;
    pet.dernierAvertissementFaim = null;
  }
  pet.energie = Math.max(0, pet.energie - heuresPassees * BAISSE_ENERGIE_PAR_HEURE);
  pet.amitie = Math.max(0, pet.amitie - heuresPassees * BAISSE_AMITIE_PAR_HEURE);
  pet.derniereMaj = maintenant.toISOString();
  verifierMortPet(maintenant);
  reinitialiserCompteurGamelle();
  sauvegarderPet();
}

function verifierMortPet(maintenant) {
  if (pet.faim > 0) return;
  let faimAZeroDepuis = Date.parse(pet.faimAZeroDepuis);
  if (!Number.isFinite(faimAZeroDepuis)) {
    faimAZeroDepuis = maintenant.getTime();
    pet.faimAZeroDepuis = maintenant.toISOString();
  }
  const tempsRestant = DELAI_MORT_FAIM_MS - (maintenant.getTime() - faimAZeroDepuis);
  if (tempsRestant <= 0) {
    pet.xp = 0;
    pet.faim = 50;
    pet.energie = 50;
    pet.faimAZeroDepuis = null;
    pet.dernierAvertissementFaim = null;
    pet.derniereMaj = maintenant.toISOString();
    alert("Ton pet est mort après 7 jours sans manger. Il a été réanimé automatiquement, mais a perdu toute son XP et ses niveaux.");
    return;
  }

  const dernierAvertissement = Date.parse(pet.dernierAvertissementFaim);
  if (!Number.isFinite(dernierAvertissement) ||
      maintenant.getTime() - dernierAvertissement >= DELAI_AVERTISSEMENT_MORT_MS) {
    pet.dernierAvertissementFaim = maintenant.toISOString();
    const joursRestants = Math.ceil(tempsRestant / (24 * 60 * 60 * 1000));
    alert("La faim de ton pet est à 0 %. Il lui reste " + joursRestants +
      (joursRestants === 1 ? " jour" : " jours") +
      " avant de mourir. Nourris-le pour éviter la perte de toute son XP.");
  }
}

let derniereMajPetAuRetour = 0;

function actualiserPetAuRetour() {
  const maintenant = Date.now();
  if (maintenant - derniereMajPetAuRetour < 1000) return;
  derniereMajPetAuRetour = maintenant;
  appliquerTempsEcoule();
  verifierBonusAleatoire();
  afficherPet();
}

document.addEventListener("visibilitychange", function() {
  if (!document.hidden) actualiserPetAuRetour();
});

window.addEventListener("pageshow", function(evenement) {
  if (evenement.persisted) actualiserPetAuRetour();
});

function notifierGamelle() {
  window.dispatchEvent(new CustomEvent("pet:gamelle-change", {
    detail: { repasDisponibles: pet.repasDisponibles }
  }));
}

function remplirGamelle() {
  reinitialiserCompteurGamelle();
  if (pet.remplissagesGamelle >= MAX_REMPLISSAGES_PAR_JOUR) {
    alert("La limite de remplissages pour aujourd'hui est atteinte.");
    afficherPet();
    return;
  }
  if (!peutAgir(pet.prochaineGamelle)) {
    alert(`Tu pourras remplir la gamelle dans ${minutesRestantes(pet.prochaineGamelle)} min.`);
    afficherPet();
    return;
  }
  if (argent < PRIX_REPAS_PET) {
    alert("Il te faut " + PRIX_REPAS_PET + " 💰 pour remplir la gamelle.");
    afficherPet();
    return;
  }
  if (!confirm("Acheter une portion pour " + PRIX_REPAS_PET + " 💰 ?")) return;

  ajouterTransaction("Nourriture du pet", -PRIX_REPAS_PET, { type: "pet" });
  pet.repasDisponibles += 1;
  pet.remplissagesGamelle += 1;
  pet.prochaineGamelle = new Date(Date.now() + COOLDOWN_GAMELLE_MS).toISOString();
  sauvegarderPet();
  notifierGamelle();
  afficherPet();
}

function caresserPet() {
  if (!peutAgir(pet.prochainCaresser)) return false;
  pet.amitie = Math.min(100, pet.amitie + GAIN_CARESSER);
  pet.prochainCaresser = new Date(Date.now() + COOLDOWN_CARESSER_MS).toISOString();
  sauvegarderPet();
  window.dispatchEvent(new Event("pet:caresse"));
  afficherPet();
  return true;
}

function traiterActionPet(evenement) {
  const action = evenement.detail && evenement.detail.action;
  let trouvaille = null;
  if (action === "manger") {
    pet.repasDisponibles = Math.max(0, pet.repasDisponibles - 1);
    pet.faim = Math.min(100, pet.faim + 35);
    notifierGamelle();
  } else if (action === "dormir") {
    pet.energie = Math.min(100, pet.energie + 45);
  } else if (action === "jouer") {
    reinitialiserCompteurJeu();
    if (pet.partiesJouees >= MAX_PARTIES_PAR_JOUR) return;
    pet.partiesJouees += 1;
    pet.amitie = Math.min(100, pet.amitie + 15);
    pet.energie = Math.max(0, pet.energie - 10);
    if (pet.faim >= 35 && pet.energie >= 35 && pet.amitie >= 30) {
      trouvaille = trouverSouvenirPet();
    }
  } else {
    return;
  }
  if (action === "manger") {
    pet.faimAZeroDepuis = null;
    pet.dernierAvertissementFaim = null;
    ajouterXpPet("nourrir");
  } else if (action === "jouer") {
    ajouterXpPet("jouer");
  }
  sauvegarderPet();
  afficherPet();
  if (trouvaille) {
    window.dispatchEvent(new CustomEvent("pet:souvenir", {
      detail: { nom: trouvaille.nom, symbole: trouvaille.symbole }
    }));
  }
}

function verifierBonusAleatoire() {
  const bonusEnCours = pet.finBonus && new Date(pet.finBonus) > new Date();
  const petHeureux = pet.faim > 70 && pet.energie > 70 && pet.amitie > 70;
  const maintenant = Date.now();
  const dernierTirage = new Date(pet.dernierTirageBonus).getTime();
  const tirageAutorise = !Number.isFinite(dernierTirage) ||
    maintenant - dernierTirage >= DELAI_TIRAGE_BONUS_MS;

  if (!bonusEnCours && petHeureux && tirageAutorise) {
    pet.dernierTirageBonus = new Date(maintenant).toISOString();
    if (Math.random() < CHANCE_BONUS) {
      pet.finBonus = new Date(maintenant + DUREE_BONUS_MS).toISOString();
    }
    sauvegarderPet();
  }
}

function bonusActif() {
  return pet.finBonus && new Date(pet.finBonus) > new Date();
}

function etatPet() {
  if (pet.faim < 15 && pet.energie < 15) return "En détresse";
  if (pet.faim < 25) return "Affamé";
  if (pet.energie < 20) return "Épuisé";
  if (pet.amitie < 20) return "Réservé";
  if (pet.faim < 45) return "Petit creux";
  if (pet.energie < 35) return "Fatigué";
  if (pet.amitie < 35) return "En demande d’attention";
  if (pet.faim >= 75 && pet.energie >= 75 && pet.amitie >= 65) return "Épanoui";
  return "Content";
}

function besoinPet() {
  if (pet.faim < 20 && pet.energie < 20) return "Il a besoin de manger et de dormir.";
  if (pet.faim < 30) {
    return pet.repasDisponibles > 0
      ? "Il se dirige vers sa gamelle."
      : "Une portion lui ferait du bien.";
  }
  if (pet.energie < 25) return "Il a besoin de repos près de son lit.";
  if (pet.amitie < 25) return "Une caresse ou une partie lui ferait plaisir.";
  if (pet.faim < 50) return "Il commence à avoir un petit creux.";
  if (pet.energie < 45) return "Une sieste lui ferait du bien.";
  if (pet.amitie < 45) return "Il aimerait passer un peu de temps avec toi.";
  return "Aucun besoin urgent : profite de sa bonne humeur !";
}

function afficherBarreStatPet(nom, valeur) {
  const barre = document.getElementById("pet-" + nom + "-barre");
  const valeurBornee = Math.max(0, Math.min(100, valeur));
  barre.setAttribute("aria-valuenow", Math.round(valeurBornee));
  barre.querySelector("span").style.width = valeurBornee + "%";
  barre.classList.toggle("pet-stat-bas", valeurBornee < 50);
  barre.classList.toggle("pet-stat-critique", valeurBornee < 25);
}

function afficherPet() {
  reinitialiserCompteurGamelle();
  const bulle = document.getElementById("pet-info-bulle");
  if (!bulle) return;
  const valeurs = { faim: pet.faim, energie: pet.energie, amitie: pet.amitie };
  Object.keys(valeurs).forEach(function(nom) {
    bulle.querySelector("#pet-" + nom).textContent = Math.round(valeurs[nom]) + "%";
    afficherBarreStatPet(nom, valeurs[nom]);
  });
  bulle.querySelector("#pet-etat").textContent = etatPet();
  bulle.querySelector("#pet-besoin").textContent = besoinPet();
  const progressionXp = progressionXpPet();
  bulle.querySelector("#pet-niveau").textContent = progressionXp.niveau;
  bulle.querySelector("#pet-xp-texte").textContent =
    progressionXp.xp + " / " + progressionXp.xpPourNiveauSuivant + " XP";
  const barreXp = bulle.querySelector("#pet-xp-barre");
  barreXp.setAttribute("aria-valuenow", progressionXp.xp);
  barreXp.setAttribute("aria-valuemax", progressionXp.xpPourNiveauSuivant);
  bulle.querySelector("#pet-xp-progression").style.width =
    (progressionXp.xp / progressionXp.xpPourNiveauSuivant * 100) + "%";
  bulle.querySelector("#pet-gamelle").textContent =
    `${pet.repasDisponibles} portion(s) · ${pet.remplissagesGamelle}/${MAX_REMPLISSAGES_PAR_JOUR} remplissages aujourd'hui · ${PRIX_REPAS_PET} 💰/portion` +
    (pet.remplissagesGamelle >= MAX_REMPLISSAGES_PAR_JOUR
      ? " · limite atteinte"
      : peutAgir(pet.prochaineGamelle)
        ? ""
        : ` · prochain remplissage dans ${minutesRestantes(pet.prochaineGamelle)} min`);
  reinitialiserCompteurJeu();
  bulle.querySelector("#pet-jeu").textContent =
    `Parties aujourd'hui : ${pet.partiesJouees}/${MAX_PARTIES_PAR_JOUR}`;
  bulle.querySelector("#pet-bonus").textContent =
    bonusActif() ? "Bonus actif (x2 argent) ✅" : "Pas de bonus";
  bulle.querySelector("#pet-caresser").textContent = peutAgir(pet.prochainCaresser)
    ? "Double-clique pour caresser."
    : `Caresser à nouveau dans ${minutesRestantes(pet.prochainCaresser)} min.`;
  reinitialiserCompteurDressage();
  const tours = toursDebloques();
  bulle.querySelector("#pet-dressage-resume").textContent =
    tours.length ? "Tours appris : " + tours.map(function(tour) { return tour.nom; }).join(" · ")
      : "Tours à apprendre : Assis";
  bulle.querySelector("#pet-dressage-lancer").textContent =
    pet.entrainementsAujourdhui >= MAX_ENTRAINEMENTS_PAR_JOUR
      ? "🎓 Entraînement terminé pour aujourd'hui"
      : "🎓 Jouer au jeu de mémoire";
  const trouvailles = SOUVENIRS_PET.filter(function(souvenir) {
    return pet.souvenirs.indexOf(souvenir.id) !== -1;
  });
  bulle.querySelector("#pet-collection-resume").textContent =
    "🎒 Petits trésors : " + trouvailles.length + "/" + SOUVENIRS_PET.length;
  bulle.querySelector("#pet-collection").innerHTML = SOUVENIRS_PET.map(function(souvenir) {
    const trouve = pet.souvenirs.indexOf(souvenir.id) !== -1;
    return "<li>" + (trouve ? souvenir.symbole + " " + souvenir.nom : "❔ À découvrir") + "</li>";
  }).join("");
  const derniereTrouvaille = SOUVENIRS_PET.find(function(souvenir) {
    return souvenir.id === pet.dernierSouvenir;
  });
  bulle.querySelector("#pet-derniere-trouvaille").textContent = derniereTrouvaille
    ? "Dernière trouvaille : " + derniereTrouvaille.symbole + " " + derniereTrouvaille.nom
    : "Joue avec lui pour l’aider à dénicher des petits trésors.";
}

window.addEventListener("pet:action-terminee", traiterActionPet);
window.addEventListener("pet:pret", notifierGamelle);
window.addEventListener("pet:popup-prete", function() {
  afficherPet();
  notifierGamelle();
  initialiserInterfaceDressage();
});
if (document.getElementById("pet-info-bulle")) {
  afficherPet();
  notifierGamelle();
}
