MR.ND PERFORMANCE — RECONSTRUCTION V1
======================================

DOMAIN
- Domaine officiel confirmé : https://mrnd-performance.fr
- Registrar : Infomaniak.
- Le domaine est acheté. Les DNS et le HTTPS Netlify restent à connecter et vérifier.

BRANCHE DE TRAVAIL
- Branche isolée : rebuild/v1-foundation
- La branche main / l'ancien site restent inchangés.
- Ne pas fusionner vers main ni publier avant les tests et la revue.

FONDATION DÉJÀ CRÉÉE
- Nouvelle page d'accueil sombre noir/orange dans public/index.html.
- Plan de reconstruction et checklist domaine/production.
- Migration Supabase : public.ecu_orders, public.admin_users, public.order_events.
- RLS activée sur les trois tables.
- Bucket dédié mrnd-ecu-private créé, privé, limite 8 MiB.
- Ancien bucket ecu clients conservé sans modification.
- Espace admin initial dans public/admin/index.html.
- Fonctions admin : liste des commandes, téléchargement signé du fichier source, dépôt du fichier final et livraison par Resend.
- Toutes les fonctions admin valident un jeton Supabase Auth et l'adresse autorisée mrndperf@gmail.com côté serveur.

ARCHITECTURE CIBLE
- Frontend et fonctions : Netlify.
- Base de données, Auth et Storage privé : Supabase (région EU).
- Paiement : Stripe Checkout + webhook signé.
- E-mails transactionnels : Resend.
- Code : GitHub.

URLS
- Site public actuel de production (ancien) : https://mrnd-performance.netlify.app
- Nouveau panneau admin (après déploiement de la branche et configuration Auth) : /admin/
- Domaine cible : https://mrnd-performance.fr

VARIABLES NETLIFY
Déjà présentes (valeurs secrètes masquées) :
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- STRIPE_SECRET_KEY

À configurer avant activation :
- STRIPE_WEBHOOK_SECRET
- RESEND_API_KEY
- RESEND_FROM_EMAIL

Le code d'administration contient un fallback vers la clé Supabase publishable actuelle, qui n'est pas un secret. Ne jamais placer SUPABASE_SERVICE_ROLE_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET ou RESEND_API_KEY dans le frontend ou GitHub.
SUPABASE_BUCKET n'est pas utilisé par les nouvelles fonctions V1 qui ciblent explicitement mrnd-ecu-private. La variable existante porte une ancienne valeur et sa modification via l'API Netlify a renvoyé une erreur 403/422.

CONFIGURATION SUPABASE AUTH À FAIRE
- Ajouter les Redirect URLs autorisées : https://mrnd-performance.netlify.app/admin/ et https://mrnd-performance.fr/admin/.
- Vérifier l'envoi d'un lien de connexion e-mail.
- L'accès serveur est limité à mrndperf@gmail.com ; une autre adresse reçoit un refus 403.
- Le compte administrateur doit être confirmé dans Supabase Auth.

CONFIGURATION RESEND À FAIRE
- Créer/activer un compte Resend.
- Authentifier le domaine mrnd-performance.fr par les enregistrements DNS fournis par Resend.
- Ajouter RESEND_API_KEY et RESEND_FROM_EMAIL dans Netlify (scope Functions/Runtime).
- Ne pas lancer la livraison réelle avant un test d'e-mail.

À NOTER
- La page d'accueil est une fondation visuelle, pas encore la boutique.
- Le formulaire client, le panier, les tarifs, et le tunnel Stripe complet restent à reconstruire.
- Les fichiers stockés dans mrnd-ecu-private ne sont pas publics.
- Un lien signé est temporaire ; il doit être protégé et expirer.
- Les prestations et tarifs seront définis à la dernière étape, conformément au choix du propriétaire.
- Ne pas proposer de suppression des systèmes antipollution sur des véhicules utilisés sur route ouverte.
