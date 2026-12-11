# Plafond staging de 10 USD — 11 décembre 2026

## Autorisation et portée

Flo a explicitement demandé « Augmente le a 10$ ». Cette autorisation fixe le **plafond cumulatif de PlayMint-Staging à 10 USD**, soit 10 000 000 microUSD. Elle ne constitue pas un ajout de 10 USD au plafond de 5 USD.

La préparation locale ne modifie aucun wallet distant et ne lance aucun appel Gemini. L’application distante et le déploiement sont traités séparément. Le précontrôle transmis avant application indiquait : approved 5 000 000, held 4 623 985, disponible 376 015, réglé 3 212 041 et anciennes réservations non réglées 1 411 944 microUSD. Le reçu de l’application figure ci-dessous.

## Modifications et gardes conservées

- `qualify-guest-world.mjs` accepte explicitement 3, 5 ou 10 USD et conserve l’égalité exacte avec le wallet.
- `prepare-resumed-preview.mjs` lit le wallet staging et choisit uniquement 5 ou 10 USD. La démo reste préparée avec `--without-boss`, donc `cacheOnly:true` et `providers:{}`. Les neuf images et leurs empreintes restent contrôlées.
- Le schéma versionné autorise au maximum 10 000 000 ; modifier ce fichier ne migre pas une table existante.
- La migration ci-dessous verrouille la table puis le singleton, exige le plafond 5 USD et sa contrainte attendue, relève le plafond à 10 USD sans écrire `held_micro` ni les tentatives. Si 10 USD est déjà en place, elle exige également la contrainte exacte et ne réécrit rien. Tout état inattendu provoque un rollback.
- Les limites configurées par run et visiteur/24 h restent à 3 USD. Leur borne technique de 5 USD dans `artLedger.js` reste inchangée. Les garde-fous de branche, origine, staging, droits, QA et références désactivées restent en vigueur.

## SQL exact préparé

À appliquer uniquement au projet staging `fcvohqfyoxdwunqdsthc`, via la migration distante autorisée. Le fichier SQL préparé est conservé dans scratch. Supabase a enregistré la migration sous la version canonique `20261211171320`, nom `approve_playmint_staging_wallet_10_usd`. Elle reste documentée ici dans le périmètre manuel de staging ; aucun fichier de migration automatique destiné à la production n’est ajouté.

```sql
-- Flo authorized a cumulative staging ceiling of 10 USD on 2026-12-11.
-- Apply only to PlayMint-Staging (fcvohqfyoxdwunqdsthc).
begin;
lock table public.pm_art_wallet in access exclusive mode;
do $$
declare
  wallet public.pm_art_wallet%rowtype;
  constraint_definition text;
  constraint_validated boolean;
  held_after bigint;
begin
  select * into strict wallet from public.pm_art_wallet where singleton for update;
  if wallet.approved_micro not in (5000000,10000000) then
    raise exception 'Expected the authorized 5 USD wallet, or an already migrated 10 USD wallet.';
  end if;
  if wallet.held_micro<0 or wallet.held_micro>wallet.approved_micro then
    raise exception 'Wallet engagement is inconsistent; no budget change applied.';
  end if;
  select pg_get_constraintdef(oid),convalidated
    into strict constraint_definition,constraint_validated
    from pg_constraint
    where conrelid='public.pm_art_wallet'::regclass
      and conname='pm_art_wallet_approved_micro_check' and contype='c';
  if not constraint_validated or constraint_definition<>format(
    'CHECK (((approved_micro >= 0) AND (approved_micro <= %s)))',wallet.approved_micro
  ) then
    raise exception 'Unexpected wallet ceiling constraint; no budget change applied.';
  end if;
  if wallet.approved_micro=10000000 then
    return;
  end if;
  alter table public.pm_art_wallet drop constraint pm_art_wallet_approved_micro_check;
  alter table public.pm_art_wallet add constraint pm_art_wallet_approved_micro_check
    check(approved_micro between 0 and 10000000);
  update public.pm_art_wallet set approved_micro=10000000
    where singleton and approved_micro=5000000 returning held_micro into held_after;
  if not found or held_after is distinct from wallet.held_micro then
    raise exception 'Wallet approval or engagement changed unexpectedly; rolling back.';
  end if;
end $$;
commit;
```

## Vérification locale

Le test existant `scripts/test-art-wallet.mjs` vérifie la contrainte globale, les réservations, les plafonds run/visiteur, le règlement, les doublons, les soumissions concurrentes et les privilèges invités dans une base PGlite jetable. Le seuil interdit est désormais 10 000 001.

Son troisième argument optionnel permet de vérifier le SQL préparé : passage exact 5→10, engagements et tentatives conservés, seconde exécution sans effet, refus d’un plafond initial inattendu et refus d’une contrainte incorrecte. Aucun accès à la base staging ou fournisseur n’est effectué par ce test.

Commandes exécutées avec succès :

```sh
node --check scripts/qualify-guest-world.mjs
node --check scripts/prepare-resumed-preview.mjs
node --check scripts/test-art-wallet.mjs
git diff --check
```

PGlite n’est pas installé dans cet environnement. Le test PGlite et ses nouvelles branches de migration n’ont donc pas été exécutés ; aucune installation ni modification du lockfile n’a été effectuée. La syntaxe JavaScript est vérifiée et le contrôle réel après migration ci-dessous complète cette validation ciblée.

## Reçu de l’application distante

L’agent principal a appliqué le SQL exact ci-dessus via `apply_migration` au seul projet staging autorisé. Le contrôle immédiatement après application rapporte :

| Contrôle | Résultat |
|---|---:|
| `approved_micro` | 10 000 000 |
| `held_micro` | 4 623 985, inchangé |
| Disponible | 5 376 015 |
| Total réglé | 3 212 041, inchangé |
| Réservations anciennes non réglées | 1 411 944, inchangé |
| Nombre de tentatives | 112, inchangé |
| Contrainte `approved_micro` | 0 à 10 000 000 |
| RLS sur le wallet | Active |
| Droit UPDATE `anon` / `authenticated` | Refusé |
| `GET /api/art?status=1` sur le preview courant | HTTP 200, `configured` |

Aucun appel Gemini n’a été effectué pour cette hausse. Le même preview peut servir à la reprise du prompt ; les actifs déjà approuvés et l’image en attente de QA ne sont pas invalidés. La reprise reste soumise à la QA et aux réservations par étape.
