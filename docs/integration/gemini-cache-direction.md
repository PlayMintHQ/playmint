# Gemini et cache de PlayMint

Gemini demeure le fournisseur de création, de planification et de revue. Les nouvelles créations ne sont pas limitées à des univers prédéfinis. Le mode, la perspective, les capacités du moteur et les limites de budget continuent à être contrôlés. Le test Playwright n'est pas le moteur ni le stockage.

Le cache exact reste en place. La planification peut désormais recevoir une liste courte d'assets Gemini déjà approuvés et compatibles, issus du cache du même compte ou navigateur. Gemini choisit de les réutiliser seulement s'ils conviennent à la description ; sinon il demande un nouveau dessin. Un élément réutilisé reste soumis à la vérification d'intégrité et de provenance et ne provoque aucun nouveau dessin ou revue. Les références privées sont exclues de la recherche sémantique. Les anciens assets sans propriétaire explicite restent disponibles via leurs chemins de cache exact, mais ne sont pas proposés entre visiteurs. Le coût de la planification subsiste. Les limites de génération et de budget ne sont pas supprimées.

Le périmètre est celui de la préproduction, sans modification de production. Les tests simulent les réponses IA ; ils ne prouvent pas la qualité de la sélection réelle de Gemini ni un taux de réutilisation en conditions réelles.
