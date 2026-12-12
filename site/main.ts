/**
 * The demonstration page: a static host (online shop domain) for the
 * `<urban-archimate>` component. It hydrates a model, provides the
 * toolbox, answers the drop delegate (and the others, see hote.ts),
 * chooses the object of a generic element in its own dialog, and shows
 * what the component returns at save time (model without data,
 * graphics, new relations).
 */

// Polices de l'identité, embarquées (aucun appel externe), comme dans Ossie.
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';

import { dump } from 'js-yaml';

import { register, type UrbanArchimateElement } from '../src/index.ts';

register();

import { MODELES, POINTS_DE_VUE, hydrate, delegates, type ObjectChooser, type ViewAsker } from './hote.ts';

const editeur = document.getElementById('editeur') as UrbanArchimateElement;
const choixModele = document.getElementById('choix-modele') as HTMLSelectElement;
const lectureSeule = document.getElementById('lecture-seule') as HTMLInputElement;
const boutonEnregistrer = document.getElementById('bouton-enregistrer')!;
const boutonToutSelectionner = document.getElementById('bouton-tout-selectionner')!;
const compteSelection = document.getElementById('compte-selection')!;
const boutonCopier = document.getElementById('bouton-copier')!;
const boutonColler = document.getElementById('bouton-coller') as HTMLButtonElement;
const exports = document.getElementById('exports')!;
const sorties = document.getElementById('sorties')!;
const sortieModele = document.getElementById('sortie-modele')!;
const sortieGraphique = document.getElementById('sortie-graphique')!;
const sortieRelations = document.getElementById('sortie-relations')!;
const choixObjet = document.getElementById('choix-objet') as HTMLDialogElement;
const choixObjetIntro = document.getElementById('choix-objet-intro')!;
const choixObjetListe = document.getElementById('choix-objet-liste') as HTMLSelectElement;
const choixObjetOk = document.getElementById('choix-objet-ok') as HTMLButtonElement;

// « Rattacher à un objet » : la page fait choisir un objet du type de
// l'élément générique, dans sa propre fenêtre (le composant n'en ouvre pas)
const choisirObjet: ObjectChooser = (generique, candidats) => new Promise((resolve) => {
  choixObjetIntro.textContent = candidats.length
    ? `L'objet qui remplace « ${ generique.nom || generique.type } » :`
    : `Aucun objet de type « ${ generique.type } » dans l'espace.`;

  choixObjetListe.innerHTML = '';

  for (const objet of candidats) {
    const option = document.createElement('option');
    option.value = objet.cle;
    option.textContent = objet.nom ? `${ objet.nom } (${ objet.cle })` : objet.cle;
    choixObjetListe.appendChild(option);
  }

  choixObjetListe.disabled = !candidats.length;
  choixObjetOk.disabled = !candidats.length;

  choixObjet.addEventListener('close', () => {
    resolve(choixObjet.returnValue === 'ok' ? choixObjetListe.value : null);
  }, { once: true });

  choixObjet.returnValue = '';
  choixObjet.showModal();
});

const nouvelleVue = document.getElementById('nouvelle-vue') as HTMLDialogElement;
const nouvelleVueNom = document.getElementById('nouvelle-vue-nom') as HTMLInputElement;
const nouvelleVuePointDeVue = document.getElementById('nouvelle-vue-point-de-vue') as HTMLSelectElement;
const nouvelleVueOk = document.getElementById('nouvelle-vue-ok') as HTMLButtonElement;

for (const { id, libelle } of POINTS_DE_VUE) {
  const option = document.createElement('option');
  option.value = id;
  option.textContent = libelle;
  nouvelleVuePointDeVue.appendChild(option);
}

nouvelleVueNom.addEventListener('input', () => {
  nouvelleVueOk.disabled = !nouvelleVueNom.value.trim();
});

// « + » des onglets : la page demande la vue dans sa propre fenêtre, le
// point de vue choisi dans sa liste (le composant n'ouvre pas son formulaire)
const demanderVue: ViewAsker = () => new Promise((resolve) => {
  nouvelleVueNom.value = '';
  nouvelleVuePointDeVue.value = '';
  nouvelleVueOk.disabled = true;

  nouvelleVue.addEventListener('close', () => {
    resolve(nouvelleVue.returnValue === 'ok'
      ? { nom: nouvelleVueNom.value.trim(), pointDeVue: nouvelleVuePointDeVue.value || undefined }
      : null);
  }, { once: true });

  nouvelleVue.returnValue = '';
  nouvelleVue.showModal();
  nouvelleVueNom.focus();
});

for (const chemin of MODELES) {
  const option = document.createElement('option');
  option.value = chemin;
  option.textContent = hydrate(chemin).nom || chemin;
  choixModele.appendChild(option);
}

async function charger(): Promise<void> {
  sorties.classList.remove('visible');

  editeur.delegates = delegates(choisirObjet, demanderVue);

  const hydrated = hydrate(choixModele.value);
  await editeur.loadModel(hydrated);

  // centré, à un zoom lisible
  editeur.fit();
}

function montrerEnregistrement(): void {
  const { modele, graphique, nouvellesRelations } = editeur.save();

  sortieModele.textContent = dump(modele, { lineWidth: 90, noRefs: true });
  sortieGraphique.textContent = dump(graphique, { lineWidth: 90, noRefs: true });
  sortieRelations.textContent = nouvellesRelations.length
    ? dump(nouvellesRelations, { lineWidth: 90, noRefs: true })
    : '(aucune — tracez une relation entre deux objets)';

  sorties.classList.add('visible');
}

choixModele.addEventListener('change', () => {
  charger().catch(afficherErreur);
});

lectureSeule.addEventListener('change', () => {
  editeur.readOnly = lectureSeule.checked;
  charger().catch(afficherErreur);
});

boutonEnregistrer.addEventListener('click', () => {
  try {
    montrerEnregistrement();
  } catch (error) {
    afficherErreur(error as Error);
  }
});

// un bouton par format annoncé par le composant (standard d'export
// urban-*) : la page ne connaît aucun format en dur
editeur.getExportCapabilities().then((capacites) => {
  for (const format of capacites.formats) {
    const bouton = document.createElement('button');
    bouton.className = 'btn';
    bouton.type = 'button';
    bouton.textContent = format.label.replace(/\s*\(.*\)$/, '');
    bouton.title = `${ format.label } — .${ format.extension }`;
    bouton.dataset.format = format.id;

    bouton.addEventListener('click', async () => {
      try {
        const resultat = await editeur.exportDiagram({ format: format.id });
        const blob = new Blob([ resultat.content as BlobPart ], { type: resultat.mediaType });
        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = url;
        link.download = resultat.filename;
        link.click();

        URL.revokeObjectURL(url);

        for (const avertissement of resultat.warnings) {
          console.info(`export ${ format.id } : ${ avertissement.code } — ${ avertissement.message }`);
        }
      } catch (error) {
        afficherErreur(error as Error);
      }
    });

    exports.appendChild(bouton);
  }
});

// tout sélectionner depuis l'hôte : le même geste que Ctrl + A (⌘ A sur
// Mac) et que le menu du clic droit, dans la vue affichée
boutonToutSelectionner.addEventListener('click', () => {
  editeur.selectAll();
});

// copier et coller depuis l'hôte : les mêmes gestes que Ctrl + C et
// Ctrl + V (⌘ sur Mac) et que le menu du clic droit. Ce qui est copié
// reste au niveau de la page : on peut changer de vue (« Brouillon »)
// ou de modèle avant de coller. Le délégué paste de l'hôte décide de ce
// qui peut être posé (voir hote.ts).
boutonCopier.addEventListener('click', () => {
  editeur.copy();
});

boutonColler.addEventListener('click', () => {
  editeur.paste().catch(() => {
    // le composant affiche lui-même l'erreur
  });
});

// « Coller » grisé tant que rien n'est copié, et en lecture seule
const majColler = () => {
  boutonColler.disabled = !editeur.canPaste();
};

for (const evenement of [ 'copy', 'paste', 'import-done', 'vue-changed' ]) {
  editeur.addEventListener(evenement, majColler);
}

// l'événement selection porte toute la sélection et son nombre (count)
editeur.addEventListener('selection', (event) => {
  const { count } = (event as CustomEvent<{ count: number }>).detail;
  compteSelection.textContent = `${ count } sélectionné${ count > 1 ? 's' : '' }`;
});

editeur.addEventListener('changed', () => {
  // l'indicateur « modifié » de l'hôte
  document.title = '● urban-archimate — démonstration';
});

function afficherErreur(error: Error): void {
  sortieModele.textContent = String(error.message || error);
  sorties.classList.add('visible');
}

// les libellés du diagramme sont mesurés avec la police du thème : on attend
// qu'elle soit chargée avant le premier rendu
document.fonts.ready.then(charger).catch(afficherErreur);
