# Commandes centrales : contrats de lecture

La liste unifiée appartient au module ordering. Elle conserve les URLs et services de mutation propres aux deux modes. L’identité reste le couple type + UUID ; deux commandes de types différents portant le même UUID restent distinctes.

La migration additive 067 publie deux contrats SQL versionnés, suivant la décision utilisée pour la supervision plateforme : `direct_merchant_order_directory_v1`, appartenant à directsales, et `grouping_merchant_order_campaigns_v1`, appartenant à grouping. Ce sont des interfaces de lecture explicites, pas une autorisation d’importer leurs entités ou repositories. Une évolution incompatible crée une nouvelle version. Le premier expose les coordonnées minimales de la liste privée ; aucun consumer public ou global n’est autorisé à les lire. Les emails, adresses détaillées et jetons restent absents.

Le consumer exige VIEW_ORDERS dans l’organisation authentifiée, filtre chaque branche de l’union par organisation et retourne no-store. Recherche littérale, pagination et filtres sont appliqués à l’union complète, dans une transaction REPEATABLE READ. Dates Dakar, borne finale exclusive et instant asOf partagé. Les aperçus produits restent des identifiants stables ; aucune fusion par nom.

Les états financiers passent par le contrat Java public `payment::api/MerchantOrderPayments`. La lecture groupée utilise les mêmes PaymentRisk et PaymentDashboardPolicy que la console financière, avec un nombre constant de requêtes. Elle fournit séparément le règlement initial et les frais de transport. Une évaluation remplacée n’est plus une dette actuelle, mais un incident qui la concerne reste visible. Un indicateur manquant reste null : aucun paiement n’est déduit d’un état commercial ou d’une remise physique. Les abonnements et les détails opérateur ne sont pas exposés à VIEW_ORDERS.

La projection est exclusivement consultative : elle n’autorise aucune remise, aucun remboursement, aucune libération de réserve ou de stock. Les actions retournent aux services existants qui revalident leurs preuves et versions.
