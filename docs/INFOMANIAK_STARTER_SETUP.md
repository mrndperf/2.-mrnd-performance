# Déployer MR.ND PERFORMANCE chez Infomaniak

## Objectif
Publier le site statique sur le domaine acheté mrnd-performance.fr et conserver Supabase pour toutes les fonctions serveur, les données et les fichiers privés. Aucun hébergement Netlify n'est utilisé par cette architecture.

## 1. Vérifier / activer l'hébergement Starter gratuit
Le domaine est déjà enregistré chez Infomaniak. L'offre Hébergement Web Starter est incluse gratuitement avec chaque nom de domaine Infomaniak, sous réserve qu'aucun produit Web incompatible ne soit déjà associé au domaine. Elle comprend 10 Mo d'espace Web et 1 Go de trafic par mois.

Dans le Manager Infomaniak :
1. Ouvrir Web & Domaines > Domaines > mrnd-performance.fr.
2. Examiner la colonne des services liés et ouvrir « Connecter un service » si aucun hébergement Web Starter n'est déjà attaché.
3. Choisir la commande du service Web, puis sélectionner l'offre gratuite Hébergement Web Starter et associer mrnd-performance.fr.
4. Terminer l'activation et revenir à la liste « Hébergements & Sites ».
5. Ouvrir l'hébergement Starter et vérifier que mrnd-performance.fr est bien le site / domaine affecté.

Guide officiel d'activation : https://www.infomaniak.com/fr/support/faq/2002/service-mail-hebergement-web-activer-loffre-starter-gratuite-incluse-avec-un-nom-de-domaine

Ne commande pas l'hébergement Web payant pour cette étape. Notre frontend statique actuel pèse environ 43,6 Ko et tient largement dans la limite de 10 Mo.

## 2. Déposer les fichiers du site
Le dossier à publier est uniquement le contenu de public/ dans ce dépôt :
- index.html
- supabase-config.js
- admin/index.html
- demande/index.html
- merci/index.html
- mentions-legales/index.html
- confidentialite/index.html
- cgv/index.html

Dans le Manager Infomaniak, ouvrir Web FTP depuis l'hébergement Starter. Utiliser l'outil Web FTP intégré pour déposer les fichiers dans la racine Web du site. Si l'outil montre un dossier web, déposer les fichiers à l'intérieur de ce dossier. Ne pas déposer le dossier public lui-même si le site attend index.html directement à sa racine.

Guide officiel Web FTP : https://www.infomaniak.com/fr/support/faq/1083/hebergement-web-gerer-les-fichiers-a-distance-avec-un-client-ftp

L'offre Starter n'offre pas SSH. Les clients FTP externes doivent utiliser les paramètres affichés dans le Manager ; l'offre Starter autorise seulement le FTP classique sur le port 21 sans SSL/TLS. Pour éviter de transmettre les identifiants à un logiciel tiers, privilégier Web FTP dans le Manager.
Guide protocoles : https://www.infomaniak.com/fr/support/faq/446/hebergement-web-serveur-cloud-comprendre-les-protocoles-de-transfert-de-fichiers-ftp-sftp-ssh-et-leurs-limitations

## 3. Domaine et HTTPS
Lorsque le Starter est associé au domaine, les enregistrements nécessaires à l'hébergement sont généralement gérés via le service Infomaniak. Ne supprime pas les enregistrements DNS existants et ne change pas les serveurs DNS sans vérifier les instructions affichées dans le Manager.

Vérifier :
- le site s'ouvre sur https://mrnd-performance.fr ;
- le certificat SSL est actif ;
- le sous-domaine www n'est ajouté que si une redirection/alias est ensuite configuré et testé ;
- aucun ancien enregistrement AAAA ne bloque l'activation SSL du Starter (Starter ne propose pas IPv6).

## 4. Backend déjà déployé dans Supabase
Projet : givaymbezlenfmajgrss
URL API : https://givaymbezlenfmajgrss.supabase.co
Edge Function : mrnd-api
URL : https://givaymbezlenfmajgrss.supabase.co/functions/v1/mrnd-api

La fonction Edge est déployée et active. Le site public appelle directement cette fonction depuis public/supabase-config.js.

## 5. Authentification administrateur
Dans Supabase > Authentication > URL Configuration :
- Site URL : https://mrnd-performance.fr
- Redirect URL : https://mrnd-performance.fr/admin/
- Ajouter https://www.mrnd-performance.fr/admin/ uniquement si www est activé.

Le compte mrndperf@gmail.com doit exister et être confirmé dans Supabase Auth. Le fournisseur e-mail Auth doit envoyer les liens magiques.

## 6. Secrets Stripe et Resend
Dans Supabase > Edge Functions > Secrets, configurer :
- STRIPE_SECRET_KEY avec la clé Stripe TEST commençant par sk_test_ ;
- STRIPE_WEBHOOK_SECRET avec le whsec_ fourni par le webhook Stripe TEST ;
- RESEND_API_KEY ;
- RESEND_FROM_EMAIL, par exemple MR.ND PERFORMANCE <fichiers@mrnd-performance.fr> après authentification du domaine chez Resend.

Ne jamais placer ces secrets dans public/supabase-config.js ou dans GitHub.

Dans Stripe Test mode, créer une destination webhook vers :
https://givaymbezlenfmajgrss.supabase.co/functions/v1/mrnd-api/stripe-webhook

Événements :
- checkout.session.completed
- checkout.session.expired
- checkout.session.async_payment_succeeded
- checkout.session.async_payment_failed

Dans Resend, authentifier mrnd-performance.fr et ne publier que les enregistrements DNS fournis dans le tableau de bord Resend.

## 7. Nettoyage automatique
Le job pg_cron mrnd-cleanup-expired-ecu-uploads est actif toutes les heures à la minute 15. Il appelle la fonction Edge avec un jeton stocké dans Supabase Vault. Il supprime uniquement les fichiers d'origine des dépôts incomplets expirés.

## 8. Tests avant ouverture commerciale
1. Ouvrir l'accueil et les pages légales.
2. Envoyer une demande fictive et vérifier que le fichier est stocké dans le bucket privé mrnd-ecu-private.
3. Vérifier qu'une demande confirmée apparaît dans /admin/.
4. Tester la connexion par lien magique.
5. Saisir un devis et utiliser une carte de test Stripe.
6. Vérifier que le webhook passe la commande à paid_to_process.
7. Déposer un fichier final de test, vérifier l'e-mail Resend et le lien temporaire.
8. Vérifier qu'un lien expiré ne donne plus accès au fichier.

Aucune vente réelle ne doit être activée avant ces tests et la finalisation des documents juridiques. Les prestations et tarifs seront ajoutés à la dernière étape, conformément au choix du propriétaire.
