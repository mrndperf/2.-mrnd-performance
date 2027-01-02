MR.ND PERFORMANCE — RECONSTRUCTION V1
======================================

ARCHITECTURE
- Domaine : https://mrnd-performance.fr (acheté chez Infomaniak).
- Hébergement du site : Infomaniak Hébergement Web Starter (gratuit, à activer/relier au domaine).
- Frontend : site statique HTML/CSS/JavaScript publié depuis le dossier public/.
- Backend : Supabase Edge Function mrnd-api + PostgreSQL + Storage privé.
- Paiements : Stripe Checkout (mode TEST uniquement tant que les essais ne sont pas validés).
- E-mails transactionnels : Resend (configuration et domaine expéditeur à vérifier).

ÉTAT DANS LE COMPTE INFOMANIAK
- Le domaine mrnd-performance.fr est bien enregistré.
- Contrôle du tableau de bord le 2 janvier 2027 : aucun service d'hébergement Web n'apparaît encore dans « Services liés ».
- Il faut activer « Hébergement Web Starter » depuis « Connecter un service ». Cette offre gratuite est incluse avec l'achat d'un domaine chez Infomaniak, avec 10 Mo d'espace et 1 Go de trafic par mois.
- Le site statique actuel pèse environ 43,6 Ko, donc il tient largement dans la limite de 10 Mo.
- L'hébergement Starter donne accès à FTP sans SSH. Utiliser de préférence l'outil Web FTP intégré au Manager pour déposer le contenu de public/ dans la racine Web du domaine.

BRANCHE
- Branche de travail : rebuild/infomaniak-supabase.
- La branche main et le site historique ne sont pas modifiés.
- Aucun déploiement du nouveau frontend sur le domaine public n'a été effectué.
- Ne pas fusionner vers main avant les essais et la validation.

BACKEND SUPABASE
- Projet : givaymbezlenfmajgrss (région EU).
- Edge Function : mrnd-api, déployée et active (version 3 au 2 janvier 2027).
- Route publique de l'API : https://givaymbezlenfmajgrss.supabase.co/functions/v1/mrnd-api
- Routes : request-quote-upload, confirm-quote-upload, admin-orders, admin-download-original, admin-upload-final, admin-create-payment, admin-deliver, stripe-webhook, admin-cleanup-expired.
- Tables : public.ecu_orders, public.admin_users, public.order_events, public.api_rate_limits. RLS activée.
- Bucket du nouveau site : mrnd-ecu-private (privé, limite 8 MiB). L'ancien bucket ecu clients est conservé sans changement.
- Auth administrateur : l'API vérifie la session Supabase Auth et n'autorise que mrndperf@gmail.com.

AUTOMATISATIONS
- Limitation des demandes publiques par IP et fenêtre de temps via RPC SQL.
- Le nettoyage des dépôts incomplets est programmé avec pg_cron, actif toutes les heures à la minute 15.
- Le secret interne du nettoyage est conservé dans Supabase Vault ; seul son hash est dans la table privée d'autorisation.
- La migration et la programmation du job ont été appliquées et la ligne de cron vérifiée active.

PAGES STATIQUES
- public/index.html : accueil.
- public/demande/index.html : demande de devis et dépôt sécurisé du fichier original.
- public/admin/index.html : espace administrateur.
- public/merci/index.html : page de retour Stripe, elle ne prétend jamais qu'un paiement a été confirmé.
- public/mentions-legales/index.html, public/confidentialite/index.html, public/cgv/index.html : brouillons à compléter.

CONFIGURATION À FAIRE AVANT LES TESTS
1. Infomaniak : activer Hébergement Web Starter via « Connecter un service », puis déposer le contenu de public/ dans la racine Web.
2. Supabase Auth : Site URL https://mrnd-performance.fr ; ajouter l'URL de redirection https://mrnd-performance.fr/admin/ (et https://www.mrnd-performance.fr/admin/ seulement si ce sous-domaine est activé).
3. Supabase Edge Function Secrets : STRIPE_SECRET_KEY (clé sk_test_), STRIPE_WEBHOOK_SECRET (whsec_ de test), RESEND_API_KEY et RESEND_FROM_EMAIL.
4. Stripe Test mode : ajouter l'endpoint https://givaymbezlenfmajgrss.supabase.co/functions/v1/mrnd-api/stripe-webhook pour checkout.session.completed, checkout.session.expired, checkout.session.async_payment_succeeded et checkout.session.async_payment_failed.
5. Resend : vérifier le domaine mrnd-performance.fr et publier les seuls enregistrements DNS fournis par Resend (SPF/DKIM/DMARC selon leur écran).
6. Tester le lien de connexion admin, un dépôt fictif, un devis Stripe test, le webhook, le fichier final et l'e-mail de livraison.

SÉCURITÉ
- Ne jamais publier les clés secrètes dans public/, GitHub ou le navigateur.
- La clé Supabase publishable visible dans public/supabase-config.js est publique par conception.
- Les fichiers client demeurent dans un bucket privé ; les accès sont signés et temporaires.
- Le webhook vérifie la signature, le montant, la devise et l'e-mail avant de confirmer le paiement.
- Pas de paiement réel activé par cette version ; seules les clés Stripe de test sont acceptées.

À NE PAS OUVRIR ENCORE
- Le formulaire de demande est une première version technique.
- Les prestations et les tarifs restent volontairement à définir dans la dernière phase.
- Les mentions légales, la politique de confidentialité et les CGV contiennent encore des champs à compléter.
- Le compte administrateur doit être créé/confirmé dans Supabase Auth.
- Ne pas ouvrir les ventes avant les tests fonctionnels, les vérifications légales et le basculement DNS/HTTPS.
