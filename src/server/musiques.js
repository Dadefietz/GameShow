// LES MUSIQUES QUE LA CONSOLE PEUT DEMANDER AU STREAM (10/12).
//
// Le serveur ne joue rien : il BLANCHIT le choix venu du réseau. Un identifiant
// hors de cette liste est ignoré, et le réglage précédent reste. La liste
// complète — titres, fichiers, durées — vit dans `src/client/shared/musique.js` ;
// celle-ci n'en garde que les identifiants, et un contrôle unitaire
// (`tests/unit/musiques.test.js`) vérifie que les deux disent la même chose.
export const MORCEAUX_DE_MUSIQUE = ['clairiere', 'sentier', 'braises', 'conte', 'etoiles', 'feu-de-camp'];
export const MORCEAU_PAR_DEFAUT = MORCEAUX_DE_MUSIQUE[0];
export const morceauAdmis = (id) => MORCEAUX_DE_MUSIQUE.includes(id);
