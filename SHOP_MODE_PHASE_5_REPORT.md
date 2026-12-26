# Shop Mode — Phase 5 Report

## Completed
- `src/lib/ai/system-prompt.ts`: Added mandatory Rule 9 (`SHOP COMING SOON RULE`) forbidding stating or implying prices, stock status, delivery, or that InnovativeyoU sells components; directs assistant to say `"Coming soon"` and offer `"Notify me"` / `"My parts list"`.
- `src/components/ai/assistant-panel.tsx`: Replaced prices, `"In Stock"` / `"Out of stock"`, `"AI Custom Kit (N in-stock parts)"`, and `"Add All to Cart"` with `"Coming soon"`, `"Add to my parts list"` (`data-testid="ai-card-add-to-parts-list"`, `data-testid="ai-add-all-parts-list"`), and `"Notify me"` when shop is not live.
- `src/lib/guides/pdf-renderer.tsx`: Replaced `"Our catalogue"` column with `"Spec to look for / Status"` displaying `"Coming soon — Not sold by us yet"` and no prices/stock when shop is not live.
- `src/lib/review-board/render.ts`: Removed `Price` column and `"In stock"` wording when shop is not live; shows `"Coming soon"`.
