MR.ND PERFORMANCE — RECONSTRUCTION V1
======================================

Décisions validées
- Domaine officiel : mrnd-performance.fr, acheté chez Infomaniak.
- Identité visuelle : dark / noir / orange.
- Hébergement frontend : Infomaniak Web Starter gratuit (10 Mo / 1 Go de trafic mensuel), à confirmer/activer dans le Manager.
- Backend : Supabase Edge Functions, PostgreSQL et Storage privé.
- Prestations et tarifs : volontairement reportés à la dernière étape.

État de la branche rebuild/infomaniak-supabase
- Site statique et formulaires prêts pour dépôt sur l'hébergement Infomaniak.
- API Supabase Edge Function mrnd-api déployée et active (version 3 au 2 janvier 2027).
- Formulaire de demande et dépôt de fichier original en stockage privé.
- Espace d'administration avec authentification Supabase Auth et devis.
- Checkout Stripe limité au mode TEST et webhook signé qui vérifie montant, devise et e-mail.
- Livraison par Resend et lien privé signé de 48 heures, sous réserve de configuration des secrets.
- Nettoyage automatisé par pg_cron toutes les heures, token gardé dans Supabase Vault.
- Les documents juridiques sont encore des brouillons.
- La branche main et le site historique restent inchangés.
- Le nouveau site n'a pas encore été téléversé sur le domaine public.

Architecture
- Frontend : Infomaniak Web Starter, fichiers statiques dans public/.
- API : Supabase Edge Function mrnd-api.
- Base de données : Supabase PostgreSQL (région EU).
- Fichiers ECU : bucket privé Supabase mrnd-ecu-private (8 MiB max).
- Paiement : Stripe Checkout TEST avec webhook signé.
- E-mails : Resend, domaine expéditeur à vérifier.
- Code source : GitHub, branche rebuild/infomaniak-supabase.

Étapes réalisées
1. Achat du domaine mrnd-performance.fr.
2. Schéma de données public.ecu_orders, public.admin_users, public.order_events, public.api_rate_limits et RLS.
3. Création du bucket privé mrnd-ecu-private ; l'ancien bucket ecu clients est conservé.
4. Déploiement de l'API Edge mrnd-api.
5. Authentification administrateur contrôlée côté serveur pour mrndperf@gmail.com.
6. Formulaire de devis et stockage temporaire d'origine, avec limitation des appels.
7. Création de devis administrateur et flux Stripe TEST.
8. Livraison fichier final via Resend, lien signé temporaire.
9. pg_cron actif : mrnd-cleanup-expired-ecu-uploads, toutes les heures à :15.
10. Pages statiques, pages de retour et brouillons légaux.

À faire pour publier
A. Infomaniak : confirmer/activer Web Starter, associer mrnd-performance.fr, puis téléverser le contenu de public/ dans la racine Web via Web FTP.
B. Vérifier le domaine et HTTPS après activation ; ne pas modifier les DNS sans les valeurs exactes affichées par le Manager.
C. Supabase Auth : Site URL https://mrnd-performance.fr et Redirect URL https://mrnd-performance.fr/admin/. Créer et confirmer le compte mrndperf@gmail.com.
D. Supabase Edge Function Secrets : STRIPE_SECRET_KEY (sk_test_), STRIPE_WEBHOOK_SECRET (whsec_), RESEND_API_KEY et RESEND_FROM_EMAIL.
E. Stripe TEST : webhook à https://givaymbezlenfmajgrss.supabase.co/functions/v1/mrnd-api/stripe-webhook avec les événements documentés dans docs/INFOMANIAK_STARTER_SETUP.md.
F. Resend : authentifier mrnd-performance.fr avec ses valeurs DNS exactes.
G. Tests de bout en bout : connexion admin, demande fictive, fichier original, devis test, webhook, fichier final et e-mail.
H. Compléter mentions légales, confidentialité et CGV avant l'ouverture.

Important
- Aucun secret dans le frontend ou GitHub.
- La clé Supabase publishable est publique par conception.
- Les fichiers client restent privés ; aucune URL publique permanente.
- Le code ne permet pas de paiements réels tant que la logique Stripe TEST n'est pas explicitement revue et basculée après les essais.
- Pas de lancement commercial avant tests et documents juridiques finalisés.
