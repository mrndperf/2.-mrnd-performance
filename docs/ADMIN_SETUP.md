# Administration MR.ND PERFORMANCE — Supabase

## Accès
- URL : https://mrnd-performance.fr/admin/
- Adresse autorisée par le serveur : mrndperf@gmail.com.
- Connexion via lien magique Supabase Auth.
- La fonction Edge vérifie la session auprès de Supabase Auth et refuse toute autre adresse e-mail.

## Configuration Supabase Auth
Dans Authentication > URL Configuration :
- Site URL : https://mrnd-performance.fr
- Redirect URL : https://mrnd-performance.fr/admin/
- Ajouter https://www.mrnd-performance.fr/admin/ seulement si www est activé et autorisé.

Le compte mrndperf@gmail.com doit exister et être confirmé dans Supabase Auth. Le fournisseur e-mail Supabase doit envoyer les liens de connexion. Il faut tester le message avant de mettre le panneau à disposition.

## Fonction Edge
- Fonction : mrnd-api
- URL : https://givaymbezlenfmajgrss.supabase.co/functions/v1/mrnd-api
- Version active : 3
- L'authentification JWT de la passerelle est désactivée car la fonction gère elle-même l'authentification admin. Les opérations admin vérifient explicitement l'access token et l'adresse autorisée.
- Le webhook Stripe vérifie sa signature cryptographique avant de traiter l'événement.

## Parcours administrateur
1. Ouvrir /admin/ et demander le lien de connexion.
2. Ouvrir le lien depuis le même navigateur.
3. Consulter les demandes avec le véhicule, le calculateur, le nom du client et le commentaire.
4. Télécharger le fichier source via une URL signée privée.
5. Pour une demande quote_requested, saisir le service et le tarif TTC, puis générer un checkout Stripe de test.
6. Si Resend est configuré, le devis et le lien de paiement sont envoyés automatiquement. Sinon, le lien Stripe est affiché dans l'administration.
7. Le webhook n'autorise le traitement que lorsque Stripe confirme le paiement, et seulement si l'identifiant de commande, l'e-mail, la devise et le montant correspondent.
8. Sélectionner le fichier final (BIN/ORI/READ/HEX/EEP/FRF/ZIP, 8 MiB max), le déposer dans le bucket privé et déclencher l'e-mail.
9. Le lien de téléchargement envoyé au client expire au bout de 48 heures.

## Secrets à définir dans Supabase Edge Function Secrets
- STRIPE_SECRET_KEY : clé Stripe TEST commençant par sk_test_.
- STRIPE_WEBHOOK_SECRET : secret whsec_ du webhook Stripe TEST.
- RESEND_API_KEY : clé secrète Resend.
- RESEND_FROM_EMAIL : expéditeur appartenant au domaine vérifié, par exemple MR.ND PERFORMANCE <fichiers@mrnd-performance.fr>.

Ne jamais copier ces valeurs dans le site public ou GitHub.

## Nettoyage des fichiers incomplets
Le job mrnd-cleanup-expired-ecu-uploads est actif dans pg_cron toutes les heures. Il invoque le point de terminaison protégé par un jeton stocké dans Vault. Il supprime uniquement les fichiers temporaires pending/<order-id>/... des demandes awaiting_upload expirées ; les fichiers finaux des commandes livrées ne sont pas concernés.

## Limites actuelles
- Paiements TEST uniquement.
- L'adresse d'expéditeur Resend et le domaine doivent être vérifiés.
- Le compte Auth doit être confirmé et les URL de redirection configurées.
- Les devis, paiements et e-mails nécessitent un test de bout en bout avant ouverture.
- Les documents juridiques sont des brouillons.
