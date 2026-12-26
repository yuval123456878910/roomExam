# Interface rules

- Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
- Never invent testimonials, logos, user counts or stats.

- Read DESIGN.md before any interface change and follow it. Run `npm run lint:design` after editing it.
- Before calling a page done, check it with Design Slop Cop and fix what it finds.

# Project

- `npm test` runs everything. Prices are integers in agorot, sizes are cm.
- `public/js/shared/` runs in both Node and the browser: no DOM, no Node APIs.
- The Gemini key is read only in `server/app.js` and used only in `server/gemini.js`. Never send it to the browser or log it.
- Every AI set must pass `checkSet()` before it is used. Room descriptions pass `readPlan()`, colours pass `checkColors()` and online products pass `readFound()`. 3D shapes the AI describes pass `readShape()`.
- Online products: links come only from Google's source list or from what the salesperson pasted, the server never opens them, missing prices and sizes stay empty, and results are not stored apart from the item a person picks.
- Pieces drawn only for illustration (`extra: true`) never get a price and stay out of the quote's table and the WhatsApp text.
- Every interface string goes in both languages in `public/js/i18n.js`.
- Colours come from the palette variables at the top of `public/css/app.css`.
