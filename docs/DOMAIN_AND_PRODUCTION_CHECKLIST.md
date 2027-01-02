MR.ND PERFORMANCE — CHECKLIST DOMAINE & MISE EN SERVICE
===========================================================

Domaine
- mrnd-performance.fr
- Registrar : Infomaniak.
- Domaine visible dans le Manager, expiration affichée : 2 janvier 2028.
- Le domaine et l'hébergement Web sont deux produits distincts.
- Dans la page de gestion du domaine, le bouton « Connecter un service » apparaît. L'association de l'hébergement Web Starter doit être confirmée dans cette fiche avant tout téléversement.

Hébergement recommandé
- Infomaniak Web Starter gratuit inclus avec le nom de domaine.
- Limites annoncées : 10 Mo d'espace web et 1 Go de trafic mensuel.
- Le frontend courant pèse environ 43 Ko ; il entre dans cette limite.
- Pas de SSH sur Starter. Préférer Web FTP fourni dans le Manager.
- Ne pas acheter d'hébergement Web payant pour cette étape.

Activation et publication
1. Dans Infomaniak Manager, ouvrir le domaine mrnd-performance.fr.
2. Ouvrir Services liés > Connecter un service.
3. Sélectionner Hébergement Web Starter gratuit et associer le domaine, si le service n'est pas déjà actif.
4. Ouvrir l'hébergement Starter et son Web FTP.
5. Déposer le contenu du dossier public/ directement dans la racine Web, afin que index.html soit à la racine. Conserver les sous-dossiers admin/, demande/, merci/, mentions-legales/, confidentialite/ et cgv/.
6. Vérifier https://mrnd-performance.fr et le certificat SSL.
7. Ne modifier aucun enregistrement DNS manuellement sans suivre les valeurs exactes affichées par Infomaniak. L'association du service peut gérer automatiquement les valeurs nécessaires.
8. N'ajouter www que si ce sous-domaine est expressément configuré comme alias ou redirection.

Architecture actuelle
- Frontend : Infomaniak Web Starter (site statique).
- Backend/API : Supabase Edge Function mrnd-api.
- Base et Storage : Supabase EU, bucket privé mrnd-ecu-private.
- Stripe : mode test uniquement.
- E-mails : Resend, domaine expéditeur à authentifier.

Éléments Supabase
- Projet : givaymbezlenfmajgrss.
- Fonction : mrnd-api, active version 3.
- API base : https://givaymbezlenfmajgrss.supabase.co/functions/v1/mrnd-api
- Tables et RLS créées.
- Nettoyage pg_cron actif toutes les heures à la minute 15.

Secrets à ajouter dans Supabase Edge Function Secrets
- STRIPE_SECRET_KEY (sk_test_...)
- STRIPE_WEBHOOK_SECRET (whsec_...)
- RESEND_API_KEY
- RESEND_FROM_EMAIL

Configuration
- Supabase Auth Site URL : https://mrnd-performance.fr
- Redirect URL : https://mrnd-performance.fr/admin/
- Créer/confirmer mrndperf@gmail.com dans Supabase Auth.
- Stripe TEST webhook : https://givaymbezlenfmajgrss.supabase.co/functions/v1/mrnd-api/stripe-webhook
- Resend : authentifier mrnd-performance.fr via les enregistrements exacts fournis par Resend.

Ventes désactivées tant que les tests fonctionnels, les secrets, la vérification des e-mails et les documents légaux ne sont pas finalisés.
