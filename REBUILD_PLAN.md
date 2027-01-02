MR.ND PERFORMANCE — RECONSTRUCTION V1
======================================

Décisions validées
- Domaine cible : mrnd-performance.fr (domaine acheté dans l'espace Infomaniak ; configuration DNS encore à effectuer)
- Direction artistique : dark / noir / orange
- Objectif : boutique complète, espace client, espace administrateur et automatisations
- Prestations et tarifs : hors périmètre de cette première étape, à définir en dernière phase

État de cette branche
- Nouvelle page d'accueil de base dans public/index.html.
- Le site présente le futur parcours sans prétendre que le paiement ou la livraison sont déjà actifs.
- Aucun déploiement de production n'a été lancé.
- La branche main et l'ancien site restent inchangés.

Architecture cible
- Frontend : Netlify (site statique + fonctions serverless)
- Données et stockage privé : Supabase (nouveau bucket dédié `mrnd-ecu-private`, privé, 8 Mo ; ancien bucket `ecu clients` conservé)
- Paiement : Stripe Checkout + webhook signé
- E-mails transactionnels : Resend avec domaine expéditeur vérifié
- Code source : GitHub

Parcours client cible
1. Le client choisit une prestation après validation du catalogue.
2. Il renseigne e-mail, véhicule, moteur, calculateur et dépose le fichier d'origine.
3. Le fichier est stocké dans un bucket privé et lié à une commande provisoire.
4. Le serveur vérifie la commande et crée une session Stripe avec prix côté serveur.
5. Le webhook Stripe vérifie la signature et confirme le paiement.
6. L'espace admin protégé liste uniquement les commandes à traiter.
7. L'administrateur dépose le fichier final dans le stockage privé.
8. Le serveur génère un lien temporaire et envoie l'e-mail de livraison.
9. La commande est marquée livrée uniquement après confirmation de l'envoi.

Sécurité obligatoire
- Aucun secret dans le frontend ou le dépôt Git.
- Bucket Supabase privé.
- Toutes les routes d'administration valident un jeton Supabase Auth côté serveur et une liste d'administrateurs autorisés.
- Les fichiers ne sont jamais servis depuis un chemin public permanent.
- Limites de taille et validation stricte des extensions/MIME.
- Webhook Stripe vérifié sur le corps brut de la requête.
- Liens de téléchargement temporaires et à usage contrôlé autant que possible.
- Journalisation des événements sans données sensibles.
- Protection anti-abus/rate limiting et nettoyage des dépôts abandonnés avant ouverture.

Phases de réalisation
A. Fondation visuelle et structure du site — réalisée sur la branche de travail
B. Schéma Supabase, stockage privé et règles RLS — appliqués et vérifiés
C. Espace administrateur — première version du code créée ; compte Auth et URLs de redirection à configurer
D. Formulaire de demande et dépôt ECU privé — première version créée, avec limite de requêtes, confirmation d'upload et nettoyage des dépôts incomplets
E. Gestion de devis administrateur et paiement Stripe — création de devis personnalisés et Checkout TEST prêts dans le code ; webhook vérifiant montant/devise/e-mail. Secrets et tests Stripe encore nécessaires
F. Dépôt du fichier final et livraison Resend — code initial créé ; compte/domaine Resend et tests encore nécessaires
G. Nettoyage des uploads abandonnés — fonction planifiée ajoutée, à tester sur un déploiement d'aperçu
H. Tests de sécurité, légaux et de bout en bout — à faire avant lancement
I. Catalogue, prestations, tarifs et contenus commerciaux — dernière phase, conformément au choix du propriétaire
J. Domaine, DNS, HTTPS et mise en production — à finaliser en dernier

Configuration à prévoir ultérieurement
- Domaine mrnd-performance.fr acheté ; DNS à connecter à Netlify.
- Supabase : projet existant en région EU, URL, clé publique, service-role key, Auth et schéma. Bucket dédié au nouveau site : `mrnd-ecu-private` (privé, limite 8 Mo). Ancien bucket `ecu clients` conservé. La variable Netlify `SUPABASE_BUCKET` est encore sur son ancienne valeur et sa mise à jour API a échoué ; à corriger avant tout déploiement.
- Stripe : clés test/live et webhook endpoint secret.
- Resend : clé API et domaine d'envoi vérifié (le domaine racine pourra être utilisé pour authentifier l'expéditeur après configuration DNS).
- Netlify : variables d'environnement correspondantes.

Important
Ce dépôt ne constitue pas encore une boutique prête à encaisser des paiements. Ne pas annoncer de commandes actives avant les phases B à F et les tests. Les prestations proposées devront respecter la réglementation applicable aux véhicules utilisés sur route ouverte.
