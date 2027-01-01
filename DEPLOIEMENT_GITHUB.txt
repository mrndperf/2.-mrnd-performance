MR.ND PERFORMANCE — Correctif intégration Stripe / Supabase

STRUCTURE ATTENDUE
- public/index.html
- netlify/functions/create-upload-url.mjs
- netlify/functions/create-checkout.mjs
- netlify/functions/stripe-webhook.mjs
- netlify.toml
- package.json
- supabase-orders.sql

SUPABASE
- Table utilisée : public.ecu_orders
- Bucket Storage privé : Clients ECU
- Exécuter supabase-orders.sql dans le SQL Editor. Le script ajoute les colonnes attendues sans supprimer les commandes existantes.
- Le bucket doit rester PRIVÉ.

VARIABLES NETLIFY (valeurs secrètes à saisir dans Netlify, jamais dans GitHub)
- STRIPE_SECRET_KEY
- STRIPE_WEBHOOK_SECRET
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- SUPABASE_BUCKET = Clients ECU

STRIPE
Créer un endpoint webhook :
https://VOTRE-DOMAINE/.netlify/functions/stripe-webhook
Événements : checkout.session.completed et checkout.session.expired.
Copier le secret de signature whsec_... dans STRIPE_WEBHOOK_SECRET sur Netlify.

FLUX
1. Le client transmet le fichier ECU d'origine (8 Mo max).
2. Le fichier est envoyé dans le bucket privé, sous pending/<commande>/.
3. La commande provisoire est enregistrée avec payment_status=unpaid.
4. Le serveur calcule le prix depuis son catalogue, crée la session Stripe et passe la commande à payment_pending.
5. Seul un webhook Stripe dont la signature est validée peut passer une commande payée à paid_to_process.
6. L'expiration de la session marque la commande payment_expired.

LIMITES AVANT VENTE
Ce correctif ne fournit pas encore d'espace administrateur, de dépôt du fichier final, d'e-mail de livraison ni de suppression automatique des fichiers abandonnés. Ne pas annoncer une livraison automatisée ni lancer de ventes réelles avant les tests de bout en bout, la configuration du webhook, la vérification des variables Netlify et la mise en place de ces fonctions.
Les commandes d'options et de calibration doivent rester conformes à la réglementation applicable. Les désactivations antipollution ne sont pas proposées pour les véhicules circulant sur route ouverte.
