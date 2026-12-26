(function() {
  const zoneObjets = document.getElementById("objets-chambre");
  const fond = document.getElementById("fond-chambre");

  function attendreChambre() {
    if (zoneObjets.querySelectorAll("img").length) return Promise.resolve();
    return new Promise(function(resolve) {
      window.addEventListener("chambre:prete", resolve, { once: true });
    });
  }

  function attendreImage(img) {
    if (img.complete) return Promise.resolve();
    return new Promise(function(resolve) {
      img.addEventListener("load", resolve, { once: true });
      img.addEventListener("error", resolve, { once: true });
    });
  }

  function pointSurImage(m, u, v) {
    const w = m.g * u + m.h * v + 1;
    return {
      x: (m.a * u + m.b * v + m.c) / w,
      y: (m.d * u + m.e * v + m.f) / w
    };
  }

  function matricePerspective(coins) {
    const p0 = { x: coins[0][0], y: coins[0][1] };
    const p1 = { x: coins[1][0], y: coins[1][1] };
    const p2 = { x: coins[2][0], y: coins[2][1] };
    const p3 = { x: coins[3][0], y: coins[3][1] };
    const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x;
    const dx3 = p0.x - p1.x + p2.x - p3.x;
    const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y;
    const dy3 = p0.y - p1.y + p2.y - p3.y;
    let g = 0, h = 0;
    if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
      const determinant = dx1 * dy2 - dy1 * dx2;
      g = (dx3 * dy2 - dy3 * dx2) / determinant;
      h = (dx1 * dy3 - dy1 * dx3) / determinant;
    }
    return {
      a: p1.x - p0.x + g * p1.x,
      b: p3.x - p0.x + h * p3.x,
      c: p0.x,
      d: p1.y - p0.y + g * p1.y,
      e: p3.y - p0.y + h * p3.y,
      f: p0.y,
      g: g,
      h: h
    };
  }

  function profondeur(img, ctx, largeur, hauteur) {
    ctx.clearRect(0, 0, largeur, hauteur);
    ctx.drawImage(img, 0, 0, largeur, hauteur);
    const pixels = ctx.getImageData(0, 0, largeur, hauteur).data;
    for (let y = hauteur - 1; y >= 0; y--) {
      for (let x = 0; x < largeur; x++) {
        if (pixels[(y * largeur + x) * 4 + 3] > 10) return y;
      }
    }
    return 0;
  }

  function bloquerCasesObjets(grille, calques, ctx, largeur, hauteur, taillePet, position, casesContact) {
    calques.filter(function(calque) {
      return calque.img.dataset.collision === "true";
    }).forEach(function(calque) {
      ctx.clearRect(0, 0, largeur, hauteur);
      ctx.drawImage(calque.img, 0, 0, largeur, hauteur);
      const pixels = ctx.getImageData(0, 0, largeur, hauteur).data;
      const rayon = Math.ceil(taillePet / 2);
      const cellulesContact = casesContact[calque.img.dataset.interaction];
      grille.forEach(function(ligne, indexLigne) {
        ligne.forEach(function(bloquee, indexColonne) {
          if (cellulesContact && cellulesContact.has(indexColonne + "," + indexLigne)) return;
          if (bloquee) return;
          const pied = position({ colonne: indexColonne, ligne: indexLigne });
          const gauche = Math.max(0, Math.floor(pied.x - rayon));
          const droite = Math.min(largeur - 1, Math.ceil(pied.x + rayon));
          const haut = Math.max(0, Math.floor(pied.y - 18));
          const bas = Math.min(hauteur - 1, Math.ceil(pied.y + 3));
          for (let y = haut; y <= bas; y++) {
            for (let x = gauche; x <= droite; x++) {
              if (pixels[(y * largeur + x) * 4 + 3] > 10) {
                ligne[indexColonne] = true;
                return;
              }
            }
          }
        });
      });
    });
  }

  function voisins(grille, cellule) {
    const directions = [
      [-1, -1], [0, -1], [1, -1],
      [-1, 0],             [1, 0],
      [-1, 1],  [0, 1],  [1, 1]
    ];
    return directions.reduce(function(resultat, direction) {
      const colonne = cellule.colonne + direction[0];
      const ligne = cellule.ligne + direction[1];
      if (ligne < 0 || ligne >= grille.length || colonne < 0 || colonne >= grille[ligne].length ||
          grille[ligne][colonne]) return resultat;
      if (direction[0] && direction[1] &&
          (grille[cellule.ligne][colonne] || grille[ligne][cellule.colonne])) return resultat;
      resultat.push({ colonne: colonne, ligne: ligne });
      return resultat;
    }, []);
  }

  function cheminsDepuis(grille, depart) {
    const file = [depart];
    const precedents = new Map();
    const cle = function(cellule) { return cellule.colonne + "," + cellule.ligne; };
    precedents.set(cle(depart), null);
    for (let index = 0; index < file.length; index++) {
      const courant = file[index];
      voisins(grille, courant).forEach(function(suivant) {
        if (precedents.has(cle(suivant))) return;
        precedents.set(cle(suivant), courant);
        file.push(suivant);
      });
    }
    return { file: file, precedents: precedents, cle: cle };
  }

  function initialiser(grilleConfig, petConfig) {
    if (!fond.naturalWidth || !grilleConfig.coins || grilleConfig.coins.length !== 4 ||
        !grilleConfig.bloquees || grilleConfig.bloquees.length !== grilleConfig.lignes ||
        grilleConfig.bloquees.some(function(ligne) {
          return ligne.length !== grilleConfig.colonnes;
        })) {
      throw new Error("La grille du pet est invalide ou l'image de la chambre est indisponible.");
    }

    fond.draggable = false;
    const grille = grilleConfig.bloquees.map(function(ligne) {
      return Array.from(ligne, function(caseGrille) { return caseGrille === "#"; });
    });
    const coins = grilleConfig.coins.map(function(coin) {
      return [coin[0] * fond.naturalWidth, coin[1] * fond.naturalHeight];
    });
    const matrice = matricePerspective(coins);
    const toile = document.createElement("canvas");
    const ctx = toile.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    const canvasObjets = document.createElement("canvas");
    const ctxObjets = canvasObjets.getContext("2d", { willReadFrequently: true });
    const largeur = fond.naturalWidth;
    const hauteur = fond.naturalHeight;
    toile.id = "pet-chambre";
    toile.width = largeur;
    toile.height = hauteur;
    canvasObjets.width = largeur;
    canvasObjets.height = hauteur;
    zoneObjets.appendChild(toile);
    const zoneSaisiePet = document.createElement("div");
    zoneSaisiePet.id = "pet-zone-glisser";
    zoneObjets.appendChild(zoneSaisiePet);
    const bulleInfo = document.createElement("div");
    bulleInfo.id = "pet-info-bulle";
    bulleInfo.className = "pet-info-bulle cache";
    bulleInfo.setAttribute("aria-live", "polite");
    bulleInfo.innerHTML =
      "<strong>🐾 Ton compagnon</strong>" +
      "<p>Humeur : <strong id=\"pet-etat\"></strong></p>" +
      "<div class=\"pet-stat\"><div><span>🥣 Faim</span><strong id=\"pet-faim\"></strong></div>" +
      "<div id=\"pet-faim-barre\" class=\"pet-stat-barre\" role=\"progressbar\" aria-label=\"Faim\" " +
      "aria-valuemin=\"0\" aria-valuemax=\"100\" aria-valuenow=\"100\"><span></span></div></div>" +
      "<div class=\"pet-stat\"><div><span>💤 Énergie</span><strong id=\"pet-energie\"></strong></div>" +
      "<div id=\"pet-energie-barre\" class=\"pet-stat-barre\" role=\"progressbar\" aria-label=\"Énergie\" " +
      "aria-valuemin=\"0\" aria-valuemax=\"100\" aria-valuenow=\"100\"><span></span></div></div>" +
      "<div class=\"pet-stat\"><div><span>💞 Amitié</span><strong id=\"pet-amitie\"></strong></div>" +
      "<div id=\"pet-amitie-barre\" class=\"pet-stat-barre\" role=\"progressbar\" aria-label=\"Amitié\" " +
      "aria-valuemin=\"0\" aria-valuemax=\"100\" aria-valuenow=\"0\"><span></span></div></div>" +
      "<p id=\"pet-besoin\" class=\"pet-besoin\"></p>" +
      "<p class=\"pet-xp-entete\"><strong>Niveau <span id=\"pet-niveau\"></span></strong>" +
      " <span id=\"pet-xp-texte\"></span></p>" +
      "<div id=\"pet-xp-barre\" class=\"pet-xp-barre\" role=\"progressbar\" " +
      "aria-label=\"Expérience du pet\" aria-valuemin=\"0\" aria-valuenow=\"0\" aria-valuemax=\"100\">" +
      "<span id=\"pet-xp-progression\"></span></div>" +
      "<p id=\"pet-jeu\"></p>" +
      "<p id=\"pet-gamelle\"></p>" +
      "<p id=\"pet-bonus\"></p>" +
      "<p id=\"pet-caresser\"></p>" +
      "<p id=\"pet-dressage-resume\"></p>" +
      "<details class=\"pet-collection\"><summary id=\"pet-collection-resume\"></summary>" +
      "<ul id=\"pet-collection\"></ul></details>" +
      "<p id=\"pet-derniere-trouvaille\"></p>" +
      "<button id=\"pet-dressage-lancer\" type=\"button\"></button>";
    zoneObjets.appendChild(bulleInfo);
    const dialogueDressage = document.createElement("dialog");
    dialogueDressage.id = "pet-dressage";
    dialogueDressage.className = "pet-dressage";
    dialogueDressage.setAttribute("aria-labelledby", "pet-dressage-titre");
    dialogueDressage.innerHTML =
      "<header class=\"pet-dressage-entete\">" +
      "<h2 id=\"pet-dressage-titre\">🎓 Le jeu de mémoire</h2>" +
      "<button id=\"pet-dressage-fermer\" type=\"button\" aria-label=\"Fermer\">×</button></header>" +
      "<p id=\"pet-dressage-message\" aria-live=\"polite\">Mémorise les mouvements, puis reproduis-les !</p>" +
      "<div id=\"pet-dressage-suite\" class=\"pet-dressage-suite\" aria-live=\"polite\">🐾</div>" +
      "<p id=\"pet-dressage-progression\" class=\"pet-dressage-progression\"></p>" +
      "<div class=\"pet-dressage-actions\" aria-label=\"Choisir un mouvement\">" +
      "<button class=\"pet-dressage-mouvement\" type=\"button\" data-mouvement=\"0\" disabled>" +
      "<span aria-hidden=\"true\">🐾</span> Patte</button>" +
      "<button class=\"pet-dressage-mouvement\" type=\"button\" data-mouvement=\"1\" disabled>" +
      "<span aria-hidden=\"true\">🌀</span> Tourne</button>" +
      "<button class=\"pet-dressage-mouvement\" type=\"button\" data-mouvement=\"2\" disabled>" +
      "<span aria-hidden=\"true\">✨</span> Hop</button></div>" +
      "<button id=\"pet-dressage-rejouer\" class=\"cache\" type=\"button\">Nouvelle suite</button>" +
      "<small>Jusqu'à 3 réussites par jour · XP et amitié, sans dépense.</small>";
    zoneObjets.appendChild(dialogueDressage);
    const notificationSouvenir = document.createElement("div");
    notificationSouvenir.id = "pet-trouvaille-toast";
    notificationSouvenir.className = "pet-trouvaille-toast cache";
    notificationSouvenir.setAttribute("role", "status");
    notificationSouvenir.setAttribute("aria-live", "polite");
    zoneObjets.appendChild(notificationSouvenir);
    let minuterieNotificationSouvenir = null;
    window.addEventListener("pet:souvenir", function(evenement) {
      notificationSouvenir.textContent =
        evenement.detail.symbole + " Nouvelle trouvaille : " + evenement.detail.nom + " !";
      notificationSouvenir.classList.remove("cache");
      if (minuterieNotificationSouvenir) clearTimeout(minuterieNotificationSouvenir);
      minuterieNotificationSouvenir = setTimeout(function() {
        notificationSouvenir.classList.add("cache");
        minuterieNotificationSouvenir = null;
      }, 3500);
    });

    const calques = Array.from(zoneObjets.querySelectorAll("img")).map(function(img, ordre) {
      img.draggable = false;
      return {
        img: img,
        ordre: ordre,
        profondeur: profondeur(img, ctxObjets, largeur, hauteur)
      };
    });
    const taille = petConfig.taille;
    ["repos", "manger", "dormir", "jouer"].forEach(function(nom) {
      if (!petConfig.animations[nom]) {
        throw new Error("Animation manquante dans data/pet.json : " + nom);
      }
    });
    const positions = new Map();
    function position(cellule) {
      const cle = cellule.colonne + "," + cellule.ligne;
      if (!positions.has(cle)) {
        positions.set(cle, pointSurImage(
          matrice,
          (cellule.colonne + 0.5) / grilleConfig.colonnes,
          (cellule.ligne + 0.5) / grilleConfig.lignes
        ));
      }
      return positions.get(cle);
    }

    function cellulesProches(interaction) {
      const calque = calques.find(function(element) {
        return element.img.dataset.interaction === interaction;
      });
      if (!calque) return [];

      ctxObjets.clearRect(0, 0, largeur, hauteur);
      ctxObjets.drawImage(calque.img, 0, 0, largeur, hauteur);
      const pixels = ctxObjets.getImageData(0, 0, largeur, hauteur).data;
      let gauche = largeur, droite = -1, haut = hauteur, bas = -1;
      for (let y = 0; y < hauteur; y++) {
        for (let x = 0; x < largeur; x++) {
          if (pixels[(y * largeur + x) * 4 + 3] <= 10) continue;
          gauche = Math.min(gauche, x);
          droite = Math.max(droite, x);
          haut = Math.min(haut, y);
          bas = Math.max(bas, y);
        }
      }
      if (droite < gauche) return [];

      const centreX = (gauche + droite) / 2;
      const centreY = (haut + bas) / 2;
      let meilleureCase = null;
      let meilleureDistance = Infinity;
      grille.forEach(function(ligne, indexLigne) {
        ligne.forEach(function(bloquee, indexColonne) {
          if (bloquee) return;
          const point = position({ colonne: indexColonne, ligne: indexLigne });
          const petGauche = Math.round(point.x - taille / 2);
          const petHaut = Math.round(point.y - taille + 3);
          const debutX = Math.max(gauche, petGauche);
          const finX = Math.min(droite, petGauche + taille - 1);
          const debutY = Math.max(haut, petHaut);
          const finY = Math.min(bas, petHaut + taille - 1);
          for (let y = debutY; y <= finY; y++) {
            for (let x = debutX; x <= finX; x++) {
              if (pixels[(y * largeur + x) * 4 + 3] > 10) {
                const dx = point.x - centreX;
                const dy = point.y - taille / 2 + 3 - centreY;
                const distance = dx * dx + dy * dy;
                if (distance < meilleureDistance) {
                  meilleureCase = { colonne: indexColonne, ligne: indexLigne };
                  meilleureDistance = distance;
                }
                return;
              }
            }
          }
        });
      });
      return meilleureCase ? [meilleureCase] : [];
    }

    function pixelOpaqueObjet(img, clientX, clientY) {
      const rect = img.getBoundingClientRect();
      const pixelX = Math.floor((clientX - rect.left) * largeur / rect.width);
      const pixelY = Math.floor((clientY - rect.top) * hauteur / rect.height);
      if (pixelX < 0 || pixelY < 0 || pixelX >= largeur || pixelY >= hauteur) return false;
      ctxObjets.clearRect(0, 0, largeur, hauteur);
      ctxObjets.drawImage(img, 0, 0, largeur, hauteur);
      return ctxObjets.getImageData(pixelX, pixelY, 1, 1).data[3] > 10;
    }

    const casesLit = cellulesProches("lit-pet");
    const casesGamelle = cellulesProches("gamelle");
    const casesContact = {
      "lit-pet": new Set(casesLit.map(function(c) { return c.colonne + "," + c.ligne; })),
      "gamelle": new Set(casesGamelle.map(function(c) { return c.colonne + "," + c.ligne; }))
    };
    bloquerCasesObjets(grille, calques, ctxObjets, largeur, hauteur, taille, position, casesContact);
    const casesLibres = [];
    grille.forEach(function(ligne, indexLigne) {
      ligne.forEach(function(bloquee, indexColonne) {
        if (!bloquee) casesLibres.push({ colonne: indexColonne, ligne: indexLigne });
      });
    });
    if (!casesLibres.length) throw new Error("La grille du pet ne contient aucune case libre.");

    function cellulePlusProche(xPet, yPet) {
      let meilleureCase = casesLibres[0];
      const pointInitial = position(meilleureCase);
      let dx = pointInitial.x - xPet;
      let dy = pointInitial.y - yPet;
      let meilleureDistance = dx * dx + dy * dy;
      casesLibres.forEach(function(c) {
        const point = position(c);
        dx = point.x - xPet;
        dy = point.y - yPet;
        const distance = dx * dx + dy * dy;
        if (distance < meilleureDistance) {
          meilleureCase = c;
          meilleureDistance = distance;
        }
      });
      return meilleureCase;
    }

    let cellule = casesLibres[Math.floor(Math.random() * casesLibres.length)];
    let trajet = [];
    let x = position(cellule).x;
    let y = position(cellule).y;
    let animation = "repos";
    let frame = 0;
    let tempsFrame = 0;
    let actionEnCours = null;
    let repasDisponibles = 0;
    let deplacementObjet = null;
    let deplacementPet = null;
    let clicPetEnAttente = null;
    let minuterieBulleInfo = null;
    const DELAI_DOUBLE_CLIC_MS = 300;
    const DUREE_BULLE_INFO_MS = 10000;
    let pauseJusqua = performance.now() + 800;
    let dernierTemps = performance.now();
    const imagePet = new Image();
    imagePet.src = petConfig.image;
    let alphaSpritePet = null;

    function choisirDestination() {
      const resultats = cheminsDepuis(grille, cellule);
      if (repasDisponibles > 0 && casesGamelle.length) {
        const cible = resultats.file.find(function(option) {
          return casesGamelle.some(function(caseGamelle) {
            return option.colonne === caseGamelle.colonne && option.ligne === caseGamelle.ligne;
          });
        });
        if (cible) {
          const cheminGamelle = [];
          let courantGamelle = cible;
          while (courantGamelle &&
              (courantGamelle.colonne !== cellule.colonne || courantGamelle.ligne !== cellule.ligne)) {
            cheminGamelle.unshift(courantGamelle);
            courantGamelle = resultats.precedents.get(resultats.cle(courantGamelle));
          }
          if (!cheminGamelle.length) demarrerAction("manger");
          else trajet = cheminGamelle;
          return;
        }
      }
      if (typeof peutDormirPet === "function" && peutDormirPet() && casesLit.length) {
        const cibleLit = resultats.file.find(function(option) {
          return casesLit.some(function(caseLit) {
            return option.colonne === caseLit.colonne && option.ligne === caseLit.ligne;
          });
        });
        if (cibleLit) {
          const cheminLit = [];
          let courantLit = cibleLit;
          while (courantLit &&
              (courantLit.colonne !== cellule.colonne || courantLit.ligne !== cellule.ligne)) {
            cheminLit.unshift(courantLit);
            courantLit = resultats.precedents.get(resultats.cle(courantLit));
          }
          if (!cheminLit.length) demarrerAction("dormir");
          else trajet = cheminLit;
          return;
        }
      }
      const choix = resultats.file.filter(function(option) {
        return option.colonne !== cellule.colonne || option.ligne !== cellule.ligne;
      });
      const eloignes = choix.filter(function(option) {
        return Math.max(Math.abs(option.colonne - cellule.colonne),
          Math.abs(option.ligne - cellule.ligne)) >= 3;
      });
      const destinations = eloignes.length ? eloignes : choix;
      if (!destinations.length) return;
      const destination = destinations[Math.floor(Math.random() * destinations.length)];
      const chemin = [];
      let courant = destination;
      while (courant && (courant.colonne !== cellule.colonne || courant.ligne !== cellule.ligne)) {
        chemin.unshift(courant);
        courant = resultats.precedents.get(resultats.cle(courant));
      }
      trajet = chemin;
    }

    function demarrerAction(nom, notifierActionTerminee) {
      if (actionEnCours) return;
      actionEnCours = {
        nom: nom,
        framesJouees: 0,
        notifierActionTerminee: notifierActionTerminee !== false
      };
      animation = nom;
      frame = 0;
      tempsFrame = 0;
      trajet = [];
    }

    function verifierInteraction(cellulePet) {
      if (repasDisponibles > 0 && casesGamelle.some(function(c) {
        return c.colonne === cellulePet.colonne && c.ligne === cellulePet.ligne;
      })) {
        demarrerAction("manger");
      } else if (casesLit.some(function(c) {
        return c.colonne === cellulePet.colonne && c.ligne === cellulePet.ligne;
      }) && typeof peutDormirPet === "function" && peutDormirPet()) {
        demarrerAction("dormir");
      }
    }

    function imageAnimation(nom) {
      const definition = petConfig.animations[nom] || petConfig.animations.repos;
      if (definition.copie) {
        return {
          definition: petConfig.animations[definition.copie],
          miroir: !!definition.miroir
        };
      }
      return { definition: definition, miroir: false };
    }

    function animationAffichee() {
      const humeur = typeof window.etatPet === "function" ? window.etatPet() : "";
      const humeurFragile = ["En détresse", "Affamé", "Épuisé", "Réservé"].indexOf(humeur) !== -1;
      return animation === "repos" && humeurFragile && petConfig.animations.triste
        ? "triste"
        : animation;
    }

    function dessiner() {
      ctx.clearRect(0, 0, largeur, hauteur);
      if (!imagePet.complete || !imagePet.naturalWidth) return;
      const animationPet = imageAnimation(animationAffichee());
      const definition = animationPet.definition;
      const largeurFrame = petConfig.taille;
      const hauteurFrame = petConfig.taille;
      const sx = (frame % definition.frames) * largeurFrame;
      const sy = definition.ligne * hauteurFrame;
      const dx = Math.round(x - taille / 2);
      const dy = Math.round(y - taille + 3);
      ctx.save();
      if (animationPet.miroir) {
        ctx.translate(dx * 2 + largeurFrame, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(imagePet, sx, sy, largeurFrame, hauteurFrame, dx, dy, largeurFrame, hauteurFrame);
      ctx.restore();
    }

    function mettreAJourProfondeur() {
      let indexPet = 0;
      let conflitsMinimum = Infinity;
      let conflits = calques.filter(function(calque) { return calque.profondeur <= y; }).length;
      for (let candidat = 0; candidat <= calques.length; candidat++) {
        if (conflits < conflitsMinimum) {
          indexPet = candidat;
          conflitsMinimum = conflits;
        }
        if (candidat < calques.length) {
          conflits += calques[candidat].profondeur > y ? 1 : -1;
        }
      }
      calques.forEach(function(calque, index) {
        if (deplacementObjet && deplacementObjet.img === calque.img) {
          calque.img.style.zIndex = "1000";
          return;
        }
        calque.img.style.zIndex = String(10 + index * 2 + (index >= indexPet ? 1 : 0));
      });
      const zPet = deplacementPet && deplacementPet.aBouge
        ? "1001"
        : String(10 + indexPet * 2);
      toile.style.zIndex = zPet;
      zoneSaisiePet.style.zIndex = zPet;
      zoneSaisiePet.style.left = (Math.round(x - taille / 2) / largeur * 100) + "%";
      zoneSaisiePet.style.top = (Math.round(y - taille + 3) / hauteur * 100) + "%";
      zoneSaisiePet.style.width = (taille / largeur * 100) + "%";
      zoneSaisiePet.style.height = (taille / hauteur * 100) + "%";
    }

    function positionnerBulleInfo() {
      bulleInfo.style.left = (x / largeur * 100) + "%";
      bulleInfo.style.top = (Math.max(4, y - taille - 4) / hauteur * 100) + "%";
    }

    function afficherInfoPet() {
      if (minuterieBulleInfo) clearTimeout(minuterieBulleInfo);
      bulleInfo.classList.remove("cache");
      positionnerBulleInfo();
      minuterieBulleInfo = setTimeout(function() {
        bulleInfo.classList.add("cache");
        minuterieBulleInfo = null;
      }, DUREE_BULLE_INFO_MS);
    }

    function positionDepuisEvenement(evenement) {
      const rect = toile.getBoundingClientRect();
      return {
        x: (evenement.clientX - rect.left) * largeur / rect.width,
        y: (evenement.clientY - rect.top) * hauteur / rect.height
      };
    }

    function pixelPetOpaque(point) {
      if (!alphaSpritePet) return false;
      const animationPet = imageAnimation(animationAffichee());
      const definition = animationPet.definition;
      const dx = Math.round(x - taille / 2);
      const dy = Math.round(y - taille + 3);
      const localX = Math.floor(point.x) - dx;
      const localY = Math.floor(point.y) - dy;
      if (localX < 0 || localY < 0 || localX >= taille || localY >= taille) return false;
      const spriteX = (frame % definition.frames) * taille +
        (animationPet.miroir ? taille - 1 - localX : localX);
      const spriteY = definition.ligne * taille + localY;
      const largeurSprite = imagePet.naturalWidth;
      const indexPixel = spriteY * largeurSprite + spriteX;
      return indexPixel >= 0 && indexPixel < alphaSpritePet.length && alphaSpritePet[indexPixel];
    }

    window.afficherInfoPet = afficherInfoPet;
    window.traiterClicPet = function(evenement) {
      if (!pixelPetOpaque(positionDepuisEvenement(evenement))) return false;

      if (clicPetEnAttente) {
        clearTimeout(clicPetEnAttente);
        clicPetEnAttente = null;
        caresserPet();
        afficherInfoPet();
      } else {
        clicPetEnAttente = setTimeout(function() {
          clicPetEnAttente = null;
          afficherInfoPet();
        }, DELAI_DOUBLE_CLIC_MS);
      }
      return true;
    };

    function commencerGlisserPet(evenement) {
      if (evenement.target.closest("#pet-dressage, .pet-info-bulle")) return;
      if (deplacementPet || deplacementObjet || actionEnCours || evenement.button !== 0) return;
      const point = positionDepuisEvenement(evenement);
      if (!pixelPetOpaque(point)) return;

      const zPet = Number(toile.style.zIndex || 0);
      const objetAuDessus = calques.some(function(calque) {
        return Number(calque.img.style.zIndex || 0) > zPet &&
          pixelOpaqueObjet(calque.img, evenement.clientX, evenement.clientY);
      });
      if (objetAuDessus) return;

      evenement.stopPropagation();
      deplacementPet = {
        pointerId: evenement.pointerId,
        debutX: evenement.clientX,
        debutY: evenement.clientY,
        decalageX: x - point.x,
        decalageY: y - point.y,
        x: x,
        y: y,
        cellule: cellule,
        trajet: trajet.slice(),
        animation: animation,
        frame: frame,
        tempsFrame: tempsFrame,
        pauseJusqua: pauseJusqua,
        aBouge: false
      };
      zoneSaisiePet.setPointerCapture(evenement.pointerId);
    }

    function deplacerPet(evenement) {
      if (!deplacementPet || evenement.pointerId !== deplacementPet.pointerId) return;
      const drag = deplacementPet;
      if (!drag.aBouge &&
          Math.hypot(evenement.clientX - drag.debutX, evenement.clientY - drag.debutY) <= 4) return;
      if (!drag.aBouge) {
        drag.aBouge = true;
        trajet = [];
        animation = "repos";
        frame = 0;
        tempsFrame = 0;
      }

      const point = positionDepuisEvenement(evenement);
      x = Math.max(0, Math.min(largeur, point.x + drag.decalageX));
      y = Math.max(0, Math.min(hauteur, point.y + drag.decalageY));
      mettreAJourProfondeur();
    }

    function deposerPet(evenement) {
      if (!deplacementPet || evenement.pointerId !== deplacementPet.pointerId) return;
      deplacerPet(evenement);
      const drag = deplacementPet;
      deplacementPet = null;
      if (!drag.aBouge) {
        mettreAJourProfondeur();
        return;
      }

      cellule = cellulePlusProche(x, y);
      const point = position(cellule);
      x = point.x;
      y = point.y;
      trajet = [];
      animation = "repos";
      frame = 0;
      tempsFrame = 0;
      pauseJusqua = performance.now() + 700;
      if (clicPetEnAttente) {
        clearTimeout(clicPetEnAttente);
        clicPetEnAttente = null;
      }
      mettreAJourProfondeur();
      verifierInteraction(cellule);
      window.dispatchEvent(new CustomEvent("chambre:glisser-termine", {
        detail: {
          pointerId: evenement.pointerId,
          clientX: evenement.clientX,
          clientY: evenement.clientY,
          temps: performance.now()
        }
      }));
    }

    function annulerGlisserPet(evenement) {
      if (!deplacementPet || evenement.pointerId !== deplacementPet.pointerId) return;
      const drag = deplacementPet;
      deplacementPet = null;
      x = drag.x;
      y = drag.y;
      cellule = drag.cellule;
      trajet = drag.trajet;
      animation = drag.animation;
      frame = drag.frame;
      tempsFrame = drag.tempsFrame;
      pauseJusqua = drag.pauseJusqua;
      mettreAJourProfondeur();
    }

    function terminerAction() {
      const action = actionEnCours;
      actionEnCours = null;
      animation = "repos";
      frame = 0;
      tempsFrame = 0;
      pauseJusqua = performance.now() + 700;
      if (action.notifierActionTerminee) {
        window.dispatchEvent(new CustomEvent("pet:action-terminee", {
          detail: { action: action.nom }
        }));
      }
    }

    window.addEventListener("pet:caresse", function() {
      demarrerAction("jouer", false);
    });

    document.getElementById("chambre").addEventListener("pointerdown", commencerGlisserPet, true);
    document.addEventListener("pointermove", deplacerPet);
    document.addEventListener("pointerup", deposerPet);
    document.addEventListener("pointercancel", annulerGlisserPet);

    function commencerGlisser(img, evenement) {
      if (evenement.button !== 0 || actionEnCours ||
          !pixelOpaqueObjet(img, evenement.clientX, evenement.clientY)) return;
      evenement.preventDefault();
      evenement.stopPropagation();
      deplacementObjet = {
        img: img,
        pointerId: evenement.pointerId,
        debutX: evenement.clientX,
        debutY: evenement.clientY,
        transform: img.style.transform,
        zIndex: img.style.zIndex
      };
      img.setPointerCapture(evenement.pointerId);
      mettreAJourProfondeur();
    }

    function deplacerJouet(evenement) {
      if (!deplacementObjet || evenement.pointerId !== deplacementObjet.pointerId) return;
      const rect = fond.getBoundingClientRect();
      const dx = (evenement.clientX - deplacementObjet.debutX) * largeur / rect.width;
      const dy = (evenement.clientY - deplacementObjet.debutY) * hauteur / rect.height;
      deplacementObjet.img.style.transform =
        `translate(${dx}px, ${dy}px) ${deplacementObjet.transform || ""}`.trim();
    }

    function deposerJouet(evenement) {
      if (!deplacementObjet || evenement.pointerId !== deplacementObjet.pointerId) return;
      evenement.preventDefault();
      evenement.stopPropagation();
      const drag = deplacementObjet;
      const calque = calques.find(function(element) { return element.img === drag.img; });
      const rect = fond.getBoundingClientRect();
      let gauche = largeur, droite = -1, haut = hauteur, bas = -1;
      if (calque) {
        ctxObjets.clearRect(0, 0, largeur, hauteur);
        ctxObjets.drawImage(calque.img, 0, 0, largeur, hauteur);
        const donnees = ctxObjets.getImageData(0, 0, largeur, hauteur).data;
        for (let y = 0; y < hauteur; y++) {
          for (let x = 0; x < largeur; x++) {
            if (donnees[(y * largeur + x) * 4 + 3] <= 10) continue;
            gauche = Math.min(gauche, x);
            droite = Math.max(droite, x);
            haut = Math.min(haut, y);
            bas = Math.max(bas, y);
          }
        }
      }
      const centreJouetX = rect.left + ((gauche + droite) / 2) * rect.width / largeur +
        (evenement.clientX - drag.debutX);
      const centreJouetY = rect.top + ((haut + bas) / 2) * rect.height / hauteur +
        (evenement.clientY - drag.debutY);
      const centrePetX = rect.left + x * rect.width / largeur;
      const centrePetY = rect.top + (y - taille / 2) * rect.height / hauteur;
      const porte = Math.max(32, taille * rect.width / largeur);
      drag.img.style.transform = drag.transform;
      drag.img.style.zIndex = drag.zIndex;
      deplacementObjet = null;
      mettreAJourProfondeur();
      window.dispatchEvent(new CustomEvent("chambre:glisser-termine", {
        detail: {
          pointerId: evenement.pointerId,
          clientX: evenement.clientX,
          clientY: evenement.clientY,
          temps: performance.now()
        }
      }));
      if (droite >= gauche && Math.hypot(centreJouetX - centrePetX, centreJouetY - centrePetY) <= porte) {
        if (typeof peutJouerPet !== "function" || peutJouerPet()) {
          demarrerAction("jouer");
        } else {
          alert("La limite de parties pour aujourd'hui est atteinte.");
        }
      }
    }

    function annulerGlisser(evenement) {
      if (!deplacementObjet || evenement.pointerId !== deplacementObjet.pointerId) return;
      deplacementObjet.img.style.transform = deplacementObjet.transform;
      deplacementObjet.img.style.zIndex = deplacementObjet.zIndex;
      deplacementObjet = null;
      mettreAJourProfondeur();
    }

    const jouet = calques.find(function(calque) {
      return calque.img.dataset.interaction === "jouet";
    });
    if (jouet) jouet.img.addEventListener("pointerdown", function(e) {
      commencerGlisser(jouet.img, e);
    });
    document.addEventListener("pointermove", deplacerJouet);
    document.addEventListener("pointerup", deposerJouet);
    document.addEventListener("pointercancel", annulerGlisser);

    window.addEventListener("pet:gamelle-change", function(e) {
      repasDisponibles = e.detail.repasDisponibles;
      if (repasDisponibles > 0 && !actionEnCours) {
        trajet = [];
        pauseJusqua = performance.now();
      }
    });
    window.dispatchEvent(new Event("pet:popup-prete"));

    function avancer(temps) {
      const delta = Math.min((temps - dernierTemps) / 1000, 0.05);
      dernierTemps = temps;
      if (actionEnCours) {
        const configAnimation = imageAnimation(animation).definition;
        tempsFrame += delta;
        if (tempsFrame >= 1 / configAnimation.fps) {
          tempsFrame = 0;
          actionEnCours.framesJouees += 1;
          frame = (frame + 1) % configAnimation.frames;
          const repetitions = configAnimation.repetitions || 1;
          if (actionEnCours.framesJouees >= configAnimation.frames * repetitions) {
            terminerAction();
          }
        }
      } else if (!deplacementPet && trajet.length) {
        const prochain = position(trajet[0]);
        const dx = prochain.x - x;
        const dy = prochain.y - y;
        const distance = Math.hypot(dx, dy);
        const pas = 34 * delta;
        if (distance <= pas || distance < 0.01) {
          cellule = trajet.shift();
          x = prochain.x;
          y = prochain.y;
          verifierInteraction(cellule);
          if (!trajet.length) {
            if (!actionEnCours) {
              animation = "repos";
              pauseJusqua = temps + 700 + Math.random() * 1500;
            }
          }
        } else {
          x += dx / distance * pas;
          y += dy / distance * pas;
          animation = dy < 0 ? "marche-haut-droite" : "marche-bas-droite";
          if (dx < 0) animation = animation.replace("-droite", "-gauche");
          const configAnimation = imageAnimation(animation).definition;
          tempsFrame += delta;
          if (tempsFrame >= 1 / configAnimation.fps) {
            frame = (frame + 1) % configAnimation.frames;
            tempsFrame = 0;
          }
        }
      } else if (!deplacementPet && temps >= pauseJusqua) {
        choisirDestination();
        if (!trajet.length) pauseJusqua = temps + 1000;
      } else if (!deplacementPet) {
        const configAnimation = imageAnimation(animation).definition;
        tempsFrame += delta;
        if (tempsFrame >= 1 / configAnimation.fps) {
          frame = (frame + 1) % configAnimation.frames;
          tempsFrame = 0;
        }
      }
      mettreAJourProfondeur();
      dessiner();
      if (!bulleInfo.classList.contains("cache")) positionnerBulleInfo();
      requestAnimationFrame(avancer);
    }

    imagePet.onload = function() {
      const toileAlpha = document.createElement("canvas");
      toileAlpha.width = imagePet.naturalWidth;
      toileAlpha.height = imagePet.naturalHeight;
      const contexteAlpha = toileAlpha.getContext("2d", { willReadFrequently: true });
      contexteAlpha.drawImage(imagePet, 0, 0);
      const pixels = contexteAlpha.getImageData(0, 0, toileAlpha.width, toileAlpha.height).data;
      alphaSpritePet = new Uint8Array(toileAlpha.width * toileAlpha.height);
      for (let index = 0; index < alphaSpritePet.length; index++) {
        alphaSpritePet[index] = pixels[index * 4 + 3] > 10 ? 1 : 0;
      }
      dessiner();
    };
    imagePet.onerror = function() {
      console.error("Impossible de charger le sprite du pet :", petConfig.image);
    };
    window.dispatchEvent(new Event("pet:pret"));
    mettreAJourProfondeur();
    requestAnimationFrame(avancer);
  }

  Promise.all([
    attendreChambre().then(function() {
      return Promise.all(Array.from(zoneObjets.querySelectorAll("img"), attendreImage));
    }),
    fetch("data/grille-pet.json?v=1").then(function(response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    }),
    fetch("data/pet.json?v=2").then(function(response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    }),
    attendreImage(fond)
  ]).then(function(resultats) {
    initialiser(resultats[1], resultats[2]);
  }).catch(function(error) {
    console.error("Impossible d'initialiser le déplacement du pet :", error);
  });
})();
