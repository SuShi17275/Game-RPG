const telephone = document.getElementById("telephone");
const glissiereTelephone = document.getElementById("telephone-glissiere");
let glissementTelephone = null;
let minuterieFermetureTelephone = null;

document.getElementById("btn-telephone").onclick = function() {
  if (minuterieFermetureTelephone) {
    clearTimeout(minuterieFermetureTelephone);
    minuterieFermetureTelephone = null;
  }
  glissementTelephone = null;
  telephone.classList.remove("telephone-glissement-actif");
  telephone.style.removeProperty("--telephone-decalage-y");
  telephone.classList.remove("cache");
  afficherEcran("accueil");
};

function fermerTelephone() {
  glissementTelephone = null;
  telephone.classList.remove("telephone-glissement-actif");
  telephone.style.setProperty("--telephone-decalage-y", Math.max(
    window.innerHeight,
    telephone.offsetHeight
  ) + "px");
  if (minuterieFermetureTelephone) clearTimeout(minuterieFermetureTelephone);
  minuterieFermetureTelephone = setTimeout(function() {
    telephone.classList.add("cache");
    telephone.style.removeProperty("--telephone-decalage-y");
    minuterieFermetureTelephone = null;
  }, 220);
}

glissiereTelephone.addEventListener("pointerdown", function(evenement) {
  if (evenement.button !== 0 || glissementTelephone) return;
  evenement.preventDefault();
  glissementTelephone = {
    pointerId: evenement.pointerId,
    debutX: evenement.clientX,
    debutY: evenement.clientY
  };
  telephone.classList.add("telephone-glissement-actif");
  glissiereTelephone.setPointerCapture(evenement.pointerId);
});

glissiereTelephone.addEventListener("pointermove", function(evenement) {
  if (!glissementTelephone || evenement.pointerId !== glissementTelephone.pointerId) return;
  const decalageY = Math.max(0, evenement.clientY - glissementTelephone.debutY);
  telephone.style.setProperty("--telephone-decalage-y", decalageY + "px");
});

function terminerGlissementTelephone(evenement) {
  if (!glissementTelephone || evenement.pointerId !== glissementTelephone.pointerId) return;
  const distanceY = evenement.clientY - glissementTelephone.debutY;
  const distanceX = Math.abs(evenement.clientX - glissementTelephone.debutX);
  glissementTelephone = null;
  telephone.classList.remove("telephone-glissement-actif");
  if (distanceY >= 90 && distanceY > distanceX * 1.2) {
    fermerTelephone();
  } else {
    telephone.style.removeProperty("--telephone-decalage-y");
  }
}

glissiereTelephone.addEventListener("pointerup", terminerGlissementTelephone);
glissiereTelephone.addEventListener("pointercancel", function() {
  glissementTelephone = null;
  telephone.classList.remove("telephone-glissement-actif");
  telephone.style.removeProperty("--telephone-decalage-y");
});

document.addEventListener("keydown", function(evenement) {
  if (evenement.key === "Escape" && !telephone.classList.contains("cache")) {
    fermerTelephone();
  }
});

function afficherEcran(nom) {
  document.querySelectorAll(".ecran").forEach(function(e) { e.classList.add("cache"); });
  document.getElementById("ecran-" + nom).classList.remove("cache");
  if (nom === "banque") { afficherArgent(); afficherHistorique(); }
  if (nom === "bonus") afficherBonus();
  if (nom === "events") retourListe();
} 

function libelleJour(date) {
  const aujourdhui = new Date();
  const hier = new Date();
  hier.setDate(hier.getDate() - 1);
  if (date.toDateString() === aujourdhui.toDateString()) return "Aujourd'hui";
  if (date.toDateString() === hier.toDateString()) return "Hier";
  return date.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
}

const ICONES_OPERATION = {
  tache: "✅",
  skill: "🌱",
  event: "🎯",
  defi: "⚡",
  supp: "📬",
  impot: "🏛️",
  pet: "🐾",
  autre: "💰"
};

function typeOperation(t) {
  if (t.type) return t.type;
  // anciennes opérations enregistrées sans type
  if (t.libelle && t.libelle.indexOf("Impôts") === 0) return "impot";
  return "autre";
}

function afficherHistorique() {
  const liste = document.getElementById("liste-historique");

  const operations = historique.slice().sort(function(a, b) {
    return new Date(b.date) - new Date(a.date);
  });

  if (operations.length === 0) {
    liste.innerHTML = '<li class="operation-vide">Aucune opération pour le moment.</li>';
    return;
  }

  // Regroupe les opérations par jour
  const groupes = [];
  operations.forEach(function(t) {
    const jour = libelleJour(new Date(t.date));
    let g = groupes[groupes.length - 1];
    if (!g || g.jour !== jour) {
      g = { jour: jour, total: 0, ops: [] };
      groupes.push(g);
    }
    g.total += t.montant;
    g.ops.push(t);
  });

  // On affiche les 14 derniers jours qui contiennent des opérations
  liste.innerHTML = groupes.slice(0, 14).map(function(g) {
    const lignes = g.ops.map(function(t) {
      const positif = t.montant > 0;
      const icone = ICONES_OPERATION[typeOperation(t)] || ICONES_OPERATION.autre;
      return `
        <li class="operation ${positif ? "plus" : "moins"}">
          <span class="operation-icone">${icone}</span>
          <span class="operation-libelle">${echapper(t.libelle)}</span>
          <span class="operation-montant">${positif ? "+" : ""}${t.montant}</span>
        </li>
      `;
    }).join("");
    return `
      <li class="operation-jour">
        <span>${g.jour}</span>
        <span class="${g.total >= 0 ? "plus" : "moins"}">${g.total > 0 ? "+" : ""}${g.total}</span>
      </li>
      ${lignes}
    `;
  }).join("");
}

window.addEventListener("historique:pret", function() {
  if (typeof echapper === "function") afficherHistorique();
});
window.addEventListener("load", function() {
  historiquePret.then(afficherHistorique);
});

function afficherBonus() {
  const c = document.getElementById("liste-bonus");
  if (bonusActif()) {
    const minutes = Math.ceil((new Date(pet.finBonus) - new Date()) / 60000);
    c.innerHTML = `<p>🐾 Pet heureux : argent x2, encore ${minutes} min</p>`;
  } else {
    c.innerHTML = "<p>Aucun bonus actif pour le moment.</p>";
  }
}