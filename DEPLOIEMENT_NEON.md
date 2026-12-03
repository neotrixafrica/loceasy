# 🚀 Déployer LocEasy (Neon + Vercel)

Ce guide est le chemin de déploiement recommandé pour LocEasy. Il remplace les
anciennes instructions « Neon Serverless » qui ne correspondaient pas aux
services réellement proposés par Neon.

## Architecture

```
Navigateur
   │
   ▼
Client Next.js (Vercel)  ── /api/* (rewrite) ──►  API Next.js (Vercel)
                                                     │
                                                     ├── Neon PostgreSQL
                                                     └── Neon Object Storage (images)
```

Deux projets Vercel, une seule base Neon.

---

## 1. Base de données Neon

Le projet Neon existant s'appelle `loceasytg` (région `aws-eu-central-1`).
La branche de production contient déjà les données et les migrations.

Vérifier le schéma :

```bash
cd server
npx prisma migrate status
```

En cas de nouvelle migration :

```bash
npx prisma migrate deploy
```

> Ne lancez jamais `prisma migrate reset` ni `db:seed` sur la base de production :
> cela supprimerait les données réelles.

---

## 2. Stockage des images (Neon Object Storage)

Les images ne passent plus par Cloudinary. Le bucket `loceasy-images`
(`public_read`) est déjà créé sur la branche `production`.

Récupérer les identifiants S3 de la branche :

```bash
neon env pull --project-id rapid-pond-03143262 --branch production
```

Le fichier généré contient :

- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_ENDPOINT_URL_S3`
- `AWS_REGION`

Ajoutez aussi `S3_BUCKET=loceasy-images`.

Ces valeurs sont à renseigner dans le projet Vercel **API**.

---

## 3. Déployer l'API sur Vercel

1. Ouvrez <https://vercel.com/new>.
2. Importez le dépôt `neotrixafrica/loceasy`.
3. **Root Directory** : `server`.
4. **Framework Preset** : Next.js.
5. **Build Command** : `npx prisma generate && next build`.
6. Ajoutez les variables d'environnement :

| Variable | Valeur |
|---|---|
| `DATABASE_URL` | connection string Neon (pooler, `sslmode=require`) |
| `JWT_SECRET` | secret aléatoire de 48+ octets |
| `ADMIN_EMAILS` | votre email administrateur |
| `PAYMENT_MODE` | `saspay` (ou `kagopay`) |
| `SASPAY_SECRET_KEY` | clé secrète SasPay (`sk_test_...` ou `sk_live_...`) |
| `SASPAY_MODE` | `sandbox` ou `production` |
| `SASPAY_CHECKOUT_MODE` | `hosted` (page SasPay, recommandé) ou `push` (demande directe) |
| `SASPAY_WEBHOOK_SECRET` | secret de signature webhook SasPay |
| `APP_URL` | URL publique du client (retour après paiement) |
| `AWS_ACCESS_KEY_ID` | issu de `neon env pull` |
| `AWS_SECRET_ACCESS_KEY` | issu de `neon env pull` |
| `AWS_ENDPOINT_URL_S3` | issu de `neon env pull` |
| `AWS_REGION` | `eu-central-1` |
| `S3_BUCKET` | `loceasy-images` |
| `NODE_ENV` | `production` |

7. Déployez et notez l'URL, par exemple `https://loceasy-api.vercel.app`.
8. Vérifiez : `https://loceasy-api.vercel.app/api/health`.

---

## 4. Déployer le client sur Vercel

1. Créez un second projet Vercel depuis le même dépôt.
2. **Root Directory** : `client`.
3. **Framework Preset** : Next.js.
4. Ajoutez la variable :

| Variable | Valeur |
|---|---|
| `NEXT_PUBLIC_API_URL` | URL du projet API (étape 3) |

5. Déployez.
6. Ouvrez l'URL du client et testez : inscription, recherche, création d'annonce,
   upload d'image, réservation.

> `NEXT_PUBLIC_API_URL` est lue par le rewrite Next.js du client. Les appels
> navigateur restent sur le domaine du client (`/api/...`), ce qui évite les
> problèmes de cookies et de CORS.

---

## 5. Webhook SasPay (recommandé)

Dans le tableau de bord SasPay → Webhooks, créez un point de réception :

```
https://<api>/api/payments/saspay/callback
```

Abonnez-le à `transaction.success`, `transaction.failed` et
`transaction.cancelled`. Copiez le `signing_secret` affiché une seule fois
dans `SASPAY_WEBHOOK_SECRET`.

Le endpoint vérifie la signature HMAC SHA-256
(`X-Webhook-Signature` sur `timestamp.corps brut`) et refuse les requêtes de
plus de 5 minutes. Le paiement est aussi confirmé par polling du statut : même
si le webhook n'arrive pas, le client peut vérifier le paiement manuellement.

### Mode de paiement

`SASPAY_CHECKOUT_MODE=hosted` (recommandé au Togo) redirige le client vers la
page de paiement SasPay, où il choisit lui-même son réseau (T-Money ou Moov) et
saisit son numéro. Cela évite les échecs liés à la portabilité des numéros.

`SASPAY_CHECKOUT_MODE=push` envoie directement la demande sur le téléphone ;
c'est plus rapide, mais l'opérateur doit être choisi correctement.

Dans les deux cas, le paiement est confirmé par le webhook et/ou par polling du
statut avant de valider la réservation.

### Ancien fournisseur KagoPay

Les routes `/api/payments/kagopay/*` restent disponibles en secours. Pour les
utiliser, passez `PAYMENT_MODE=kagopay` et renseignez `KAGOPAY_API_KEY`.

---

## 6. Nom de domaine

1. Achetez un domaine (`.tg`, `.africa`, `.com`...).
2. Dans Vercel → projet **client** → Settings → Domains, ajoutez
   `loceasy.tg` (ou `www.loceasy.tg`).
3. Faites pointer les DNS indiqués par Vercel.
4. Optionnel : ajoutez aussi `api.loceasy.tg` au projet API.
5. Mettez à jour `NEXT_PUBLIC_API_URL` si l'URL de l'API change, puis redéployez.

---

## 7. Checklist avant lancement

- [ ] `JWT_SECRET` et mots de passe externes régénérés (le dépôt est public)
- [ ] `ADMIN_EMAILS` configuré
- [ ] Comptes de démonstration sécurisés ou supprimés
- [ ] Upload d'image testé en production
- [ ] Paiement SasPay testé avec un petit montant réel
- [ ] Webhook SasPay configuré
- [ ] `/api/health` répond `healthy`
- [ ] Inscription + connexion testées depuis un téléphone
- [ ] Pages Conditions et Confidentialité à jour
- [ ] Sauvegardes Neon activées

---

## Dépannage

### `P1001: Can't reach database server`

Vérifiez que la branche Neon n'est pas suspendue, que l'URL contient
`sslmode=require`, et que l'IP n'est pas bloquée par une IP Allowlist Neon.

### Les cookies ne restent pas connectés

Vérifiez que `NEXT_PUBLIC_API_URL` pointe vers l'API et que le client est bien
redéployé après modification. Le rewrite doit être actif.

### Les images ne s'affichent pas

Vérifiez `AWS_ENDPOINT_URL_S3`, `S3_BUCKET` et que le bucket est `public_read`.
Ouvrez l'URL renvoyée par `/api/upload` dans un navigateur.
