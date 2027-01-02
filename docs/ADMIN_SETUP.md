# Administration MR.ND PERFORMANCE — mise en service

## Adresse du panneau
Après déploiement de la branche de reconstruction, le panneau sera disponible sur `/admin/`.

## Compte autorisé
L'accès est restreint côté serveur à `mrndperf@gmail.com`. Le formulaire envoie un lien de connexion Supabase Auth à cette adresse. Les autres adresses sont refusées par les fonctions serveur, même si elles peuvent créer une session Supabase.

Le compte doit être créé et confirmé dans Supabase Auth. Le fournisseur e-mail doit autoriser l'envoi de liens de connexion.

## Redirect URLs Supabase Auth
Ajouter explicitement ces URL dans Authentication > URL Configuration :
- `https://mrnd-performance.netlify.app/admin/`
- `https://mrnd-performance.fr/admin/`

Ne pas utiliser un wildcard large pour les redirections administrateur.

## Variables nécessaires côté Netlify
Déjà présentes selon l'audit :
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

À ajouter avant la livraison :
- `RESEND_API_KEY` — clé secrète Resend.
- `RESEND_FROM_EMAIL` — expéditeur sur un domaine authentifié, par exemple `MR.ND PERFORMANCE <fichiers@mrnd-performance.fr>`.

La clé publishable Supabase est publique par conception et dispose d'un fallback dans les fonctions d'administration. Elle ne donne aucun droit service-role.

## Flux d'administration
1. Ouvrir `/admin/` et demander un lien de connexion.
2. Ouvrir le lien depuis le même navigateur.
3. Voir les commandes payées en attente de traitement.
4. Télécharger le fichier source via un lien signé privé de courte durée.
5. Sélectionner le fichier final (BIN/ORI/READ/HEX/EEP/FRF/ZIP, 8 MiB maximum).
6. Déposer le fichier dans le bucket privé `mrnd-ecu-private`.
7. Après vérification du fichier, la fonction d'envoi crée un lien signé de 48 heures et envoie l'e-mail via Resend.
8. Le statut passe à livré seulement après confirmation de l'envoi et mise à jour en base.

## Configuration Stripe test
- L'endpoint `/.netlify/functions/stripe-webhook` doit être ajouté dans Stripe Test mode.
- Événements : `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`.
- Ajouter le `whsec_...` de l'endpoint de test comme `STRIPE_WEBHOOK_SECRET` dans Netlify.
- La génération de devis bloque toute clé autre que `sk_test_...` dans cette version.

## Points non terminés
- La mise à jour de la configuration Netlify par API a échoué avec un accès refusé ; certaines variables devront être ajoutées via le tableau de bord.
- L'intégration Resend n'est pas activée tant que la clé API et l'expéditeur vérifié ne sont pas configurés.
- Les routes et la livraison doivent être testées sur un déploiement d'aperçu, jamais directement en production en premier.
- Le formulaire client, le checkout Stripe complet, le webhook, les pages légales et le parcours de bout en bout restent à développer/tester.

**Ne pas traiter ce panneau comme prêt à encaisser des commandes tant que ces tests ne sont pas validés.**
