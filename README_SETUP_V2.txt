MR.ND PERFORMANCE V2 — upload ECU avant paiement + webhook Stripe

Le client choisit une prestation, renseigne son véhicule et son e-mail, dépose le fichier d'origine dans un bucket Supabase privé, puis paie via Stripe. La commande passe au statut paid_to_process uniquement après webhook Stripe signé. Le client ne voit aucun nom de logiciel de traitement.
Ce starter n'automatise PAS encore l'espace admin, le traitement, l'envoi du fichier final ni la suppression programmée des commandes abandonnées. Ne pas lancer de vente réelle avant tests complets et conformité.

PRÉREQUIS
- Projet Supabase + Storage bucket privé `ecu-orders`
- Table orders : exécuter supabase-orders.sql dans Supabase SQL Editor
- Stripe webhook (checkout.session.completed) vers https://TON-DOMAINE/.netlify/functions/stripe-webhook
- Dans Netlify env vars :
  STRIPE_SECRET_KEY = sk_test_...
  SUPABASE_URL = URL projet
  SUPABASE_SERVICE_ROLE_KEY = clé service_role (secret, jamais dans GitHub/frontend)
  SUPABASE_BUCKET = ecu-orders
  STRIPE_WEBHOOK_SECRET = whsec_... du webhook

DÉPLOIEMENT
1. Sauvegarde le dépôt GitHub actuel.
2. Remplace ses fichiers par ceux de ce pack (public/, netlify/, netlify.toml, package.json, SQL, README).
3. Dans Supabase Storage, crée le bucket ecu-orders en PRIVÉ.
4. Exécute supabase-orders.sql.
5. Ajoute les variables Netlify. Ne partage jamais les clés.
6. Dans Stripe Developers > Webhooks, ajoute l'URL ci-dessus et l'événement checkout.session.completed. Copie le secret whsec_ dans Netlify.
7. Déploie. Teste avec Stripe Sandbox et un fichier ECU d'essai non sensible.
8. Vérifie que le paiement test crée le statut paid_to_process dans Supabase.

À FINALISER avant lancement :
- suppression automatique des fichiers/commandes non payés et abandonnés
- admin authentifié pour lister les commandes et télécharger le fichier d'origine
- upload du fichier final + email client et lien de téléchargement privé à durée limitée
- contrôle serveur des prix, gestion remboursement/échec/expiration
- CGV, mentions légales, politique confidentialité, durée de conservation et consentement
- tests sécurité, taille/extensions, analyse antivirus
- ne pas proposer la désactivation antipollution pour véhicules routiers.
