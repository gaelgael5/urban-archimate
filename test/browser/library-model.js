/**
 * Le modèle de test partagé par les specs des cultures et des objets en
 * erreur.
 */

/**
 * Une bibliothèque inventée : le catalogue envoie les réservations à la
 * gestion des prêts (flux, deux étiquettes : le nom et le mode), qui
 * sert le prêt de livres (service, étiquette par défaut). En anglais :
 * le catalogue et le flux seulement.
 */
export function model({ cultures = true, ...extra } = {}) {
  const base = {
    id: 'MOD-BIBLIO',
    nom: 'Bibliothèque',
    regles: {
      chemin: 'regles.yaml',
      data: { lang: 'fr', defaut: { name: '$.nom' } }
    },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 40, y: 260, l: 160, h: 70 },
              NB: { x: 40, y: 40, l: 160, h: 70 },
              NC: { x: 460, y: 40, l: 160, h: 70 }
            }
          }
        }
      }
    },
    types: [
      { chemin: 'types/processus.schema.yaml',
        data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
      { chemin: 'types/application.schema.yaml',
        data: { title: 'Application', 'x-archimate': 'ApplicationComponent' } },
      { chemin: 'types/flux.schema.yaml',
        data: {
          title: 'Flux', 'x-archimate': 'Flow',
          'x-etiquettes': [ { valeur: '$.nom' }, { valeur: '$.proprietes.mode' } ]
        } },
      { chemin: 'types/service.schema.yaml',
        data: { title: 'Service', 'x-archimate': 'Serving' } }
    ],
    documents: [
      { chemin: 'objets/prc-pret.yaml',
        data: { cle: 'PRC-PRET', type: 'processus', nom: 'Prêt de livres' } },
      { chemin: 'objets/app-cat.yaml',
        data: { cle: 'APP-CAT', type: 'application', nom: 'Catalogue des ouvrages' } },
      { chemin: 'objets/app-sigb.yaml',
        data: { cle: 'APP-SIGB', type: 'application', nom: 'Gestion des prêts' } },
      { chemin: 'objets/rel-flx.yaml',
        data: { cle: 'REL-FLX', type: 'flux', source: 'APP-CAT', cible: 'APP-SIGB',
          nom: 'envoie les réservations', proprietes: { mode: 'temps réel' } } },
      { chemin: 'objets/rel-srv.yaml',
        data: { cle: 'REL-SRV', type: 'service', source: 'APP-SIGB', cible: 'PRC-PRET',
          nom: 'sert' } }
    ],
    elements: [ 'PRC-PRET', 'APP-CAT', 'APP-SIGB' ],
    relationships: [ 'REL-FLX', 'REL-SRV' ],
    vues: [ {
      id: 'VUE-1', nom: 'Prêts',
      noeuds: [
        { id: 'NA', element: 'PRC-PRET' },
        { id: 'NB', element: 'APP-CAT' },
        { id: 'NC', element: 'APP-SIGB' } ],
      connexions: [
        { id: 'C1', relationship: 'REL-FLX', de: 'NB', vers: 'NC' },
        { id: 'C2', relationship: 'REL-SRV', de: 'NC', vers: 'NA' } ]
    } ]
  };

  if (cultures) {
    base.cultures = [ 'en-GB' ];
    base.culture_affichee = 'en-GB';
    base.libelles = {
      'en-GB': { 'APP-CAT': 'Book catalogue', 'REL-FLX': 'sends bookings' }
    };
  }

  return { ...base, ...extra };
}
