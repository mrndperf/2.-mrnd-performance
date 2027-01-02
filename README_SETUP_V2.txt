MR.ND PERFORMANCE — RECONSTRUCTION V1
======================================

DOMAIN
- Domaine officiel confirmé : https://mrnd-performance.fr
- Registrar : Infomaniak
- Domaine acheté ; DNS et HTTPS Netlify à connecter et vérifier.

BRANCHE
- Branche de travail : rebuild/v1-foundation
- Ancien site/main conservé et non modifié.
- Aucun déploiement de production lancé.
- Ne pas fusionner vers main avant revue et tests.

DÉJÀ CRÉÉ
- Nouvelle page d'accueil sombre noir/orange dans public/index.html.
- Formulaire de demande de devis dans public/demande/index.html.
- Dépôt du fichier original dans un bucket privé, avec lien d'upload signé.
- Limitation Netlify du point d'entrée de demande : 5 demandes / IP / 60 secondes.
- Confirmation de réception du fichier avant de marquer la demande quote_requested.
- Espace admin initial dans public/admin/index.html.
- Auth Supabase email link, contrôle serveur de l'identité et liste blanche mrndperf@gmail.com.
- Endpoint de liste des demandes/commandes, téléchargement signé du fichier original, dépôt du fichier final et livraison par Resend (configuration requise).
- Création d'un devis par l'administrateur avec prix saisi au moment de la demande, session Stripe Checkout en mode TEST et webhook signé qui vérifie montant, devise et e-mail.
- Schéma Supabase V1 et journal d'événements.
- Bucket dédié mrnd-ecu-private privé, 8 MiB ; ancien bucket ecu clients conservé.
- Webhook Stripe signé conservé dans la branche, mais intégration client et tarifs pas encore activés.

FONCTIONS / ROUTES
- POST /api/request-quote-upload
- POST /api/confirm-quote-upload
- GET /.netlify/functions/admin-orders
- GET /.netlify/functions/admin-download-original?orderId=<uuid>
- POST /.netlify/functions/admin-upload-final
- POST /.netlify/functions/admin-create-payment
- POST /.netlify/functions/stripe-webhook
- POST /.netlify/functions/admin-deliver
- Nettoyage planifié : cleanup-expired-uploads (toutes les 15 minutes)

VARIABLES NETLIFY
Déjà présentes (valeurs secrètes masquées) :
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- STRIPE_SECRET_KEY

À configurer avant livraison :
- STRIPE_WEBHOOK_SECRET
- RESEND_API_KEY
- RESEND_FROM_EMAIL

La clé Supabase publishable est publique par conception et peut être incluse côté navigateur. Ne jamais exposer service-role, clés Stripe secrètes ou clé Resend dans le frontend ou GitHub.
Les nouvelles fonctions de reconstruction ciblent mrnd-ecu-private explicitement et ne dépendent pas de la variable historique SUPABASE_BUCKET.

SUPABASE
- Projet existant : givaymbezlenfmajgrss, région EU.
- Tables : public.ecu_orders, public.admin_users, public.order_events.
- RLS activée et contrôles Supabase vérifiés sans alerte de sévérité warning dans le dernier audit.
- Nouveau bucket : mrnd-ecu-private, privé, limite 8 MiB.
- Ancien bucket : ecu clients, privé, conservé sans changement.
- Le compte Auth mrndperf@gmail.com reste à créer/confirmer avant d'utiliser l'espace administrateur.

PARCOURS ACTUEL
1. Le client remplit les informations véhicule et son e-mail.
2. Le serveur prépare une URL d'upload signée, limitée à un fichier et à un chemin unique.
3. Le navigateur dépose le fichier dans le bucket privé et confirme la réception.
4. La demande devient quote_requested ; aucun paiement n'est demandé à cette étape.
5. Le responsable consulte la demande et télécharge l'original dans l'espace admin.

PARCOURS À TERMINER
- Réponse/devis client avec validation du tarif.
- Catalogue et prestations (à définir à la dernière étape).
- Checkout Stripe avec prix côté serveur.
- Webhook Stripe signé, mode TEST imposé, montant/devise/e-mail contrôlés et mise à jour idempotente.
- Livraison finale Resend complète avec test boîte mail.
- Nettoyage automatique des demandes expirées et fichiers orphelins.
- Pages légales, confidentialité et CGV.
- Tests de sécurité et parcours de bout en bout.

CONFIGURATION À FAIRE
- Ajouter le domaine personnalisé mrnd-performance.fr dans Netlify et appliquer les DNS exacts communiqués par Netlify dans Infomaniak.
- Ajouter les Redirect URLs Supabase Auth : https://mrnd-performance.netlify.app/admin/ et https://mrnd-performance.fr/admin/.
- Créer/confirmer le compte Auth pour mrndperf@gmail.com.
- Créer/activer Resend, authentifier mrnd-performance.fr, puis ajouter RESEND_API_KEY et RESEND_FROM_EMAIL dans Netlify.
- Ajouter/configurer STRIPE_WEBHOOK_SECRET uniquement après validation du webhook et des événements Stripe.
- Vérifier les contrôles d'accès Netlify : le site public ne doit pas nécessiter le login d'équipe Netlify.

SÉCURITÉ ET DISPONIBILITÉ
- Les fichiers restent dans le bucket privé ; aucune URL publique permanente.
- Liens signés temporaires.
- Taille de fichier limitée à 8 MiB ; formats contrôlés.
- Endpoints de dépôt limités par IP.
- Pas de commande payante activée avant prix serveur, webhook signé et essais en mode test.
- Les prestations proposées devront respecter la réglementation applicable aux véhicules utilisés sur route ouverte.
