# Room Set Builder

A web app for furniture shops. A salesperson enters a room and a budget, and the app picks three matching sets from the shop's own catalog and shows them to scale in a 3D room. Hebrew (RTL) with an English switch, prices in ₪.

## Deploy on Render

1. Push this repository to GitHub.
2. In Render choose **New → Blueprint** and pick the repository. Render reads `render.yaml`. To use a web service you already have, set Build Command to `npm ci --omit=dev` and Start Command to `npm start`.
3. Set these under **Environment**:

| Variable | Needed | What it is |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI | Google Gemini key. Without it, or if it is wrong, the app says so and uses Demo mode. |
| `GEMINI_MODEL` | No | A model name. If empty, the server picks the newest stable Flash model the key can use. |

4. Open the site. **Demo mode** in the top bar means the AI is off. Press it to see why.

A changed variable takes effect after a redeploy.

The site has no password. Anyone with the link can open it and use the Gemini quota, up to 40 set, 120 category, 30 colour, 20 room description, 30 product shape and 15 online search requests per address every 10 minutes, and 200 online searches a day for the whole site. Set a spending limit on the key in Google AI Studio.

## Run locally

Needs Node 22.9 or newer.

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run dev
```

Open http://localhost:3000. Run the tests with `npm test`.

## Catalog file

`.xlsx` or `.csv`, with Hebrew or English column names. After upload you confirm which column is which.

| Column | Example | Notes |
| --- | --- | --- |
| name | ספה תלת מושבית | Required |
| price | 3490 | Required, in ₪ |
| size | 220x95x85 | Required, width x depth x height in cm |
| stock | 4 | Required, a whole number. 0 is imported but never chosen |
| photo | sofa.jpg or https://… | A file name is matched to photos you upload |
| color, style | בז', סקנדינבי | Used for matching and for the 3D colour |
| category | ספה | Optional. If missing it is suggested, and you can correct it |

Rows with a missing or unreadable required value are listed with the reason and are not imported. The catalog and photos stay in the browser tab and are gone when the tab closes.

A table up to 62 cm high counts as a coffee table. A higher one counts as a dining table or desk.

## How sets are chosen

**Unlimited supply** in the room form ignores the stock column, for shops that can order more. A set can then hold up to 24 of any item, and a line that needs more than the shop has shows how many are in stock.

Code removes items that are out of stock, too large or over budget. Gemini then sees only what is left and judges colour, style and what goes together. Code checks every reply: products exist, stock covers the quantity, the total is within 75%, 90% or 100% of the budget, the room's essentials are there, and everything fits on the floor. One failed check gets one retry with the error. After that the Demo mode rules build the set.

Essentials: living room, sofa and coffee table. Bedroom, bed and cabinet. Dining room, table and two chairs. Office, desk and chair.

## Online search and room colours

**Create room with AI** at the top of the room form reads a free description, fills in the room and builds the three sets. It understands which furniture is wanted, how many, a full wall of shelves, and places such as the middle of the room or near the table. The set then holds only what was asked for, plus a lamp or rug. Numbers written in the text are counted by code too, so a lost "4 chairs" is corrected, and seats round the middle stand in a circle facing it.

Things the shop does not sell, such as a monitor, a pencil case or a table with three legs, are drawn in 3D for illustration. They are marked, have no price and are left out of the quote's table, which names them under the picture.

For a room that is not one of the four usual types, press "Another room" and type its name. The AI suggests furniture for it from the kinds the shop sells, and each suggestion can be removed. Without the AI it gets a table, a seat and matching pieces.

What it understood appears under Must-have items and can be removed there. A size or budget that is not mentioned stays as it is in the form, and the app says so.

**Search online** is in the Add item and Swap dialogs. Gemini searches Google and returns products with a link to each shop. The salesperson checks the price and size on the shop's page before the item enters the set, and fills in anything that was not found. A link to a product page can be pasted instead of a search. Google opens the page, never this server, and when the shop blocks it the salesperson fills in the details.

The AI then describes the product as a list of parts (legs, cushions, boards, curved backs) with colours and materials, from the page's text and from a photo if the salesperson adds one. `public/js/shared/shape.js` checks the list, removes what would float, turns it the right way round and fits it to the exact size, and `public/js/shapes.js` builds it. If that fails, the general shape for its kind is used. The result resembles the product, it is not an exact model.

Online items show the shop's name in the quote, their stock is not known, and building new sets clears them. Google Search needs a Gemini key with billing turned on: the free plan does not include it. Google charges for searches beyond the paid plan's monthly allowance.

**Room colours** changes the walls and floor while the 3D room is on screen. It suggests colours that suit the furniture, and with the AI on it can also follow a request.

## Files

- `server.js`, `server/`: Express app, input checks, Gemini calls
- `public/js/shared/`: parsing, budget rules and floor plan, used by both the server and the browser
- `public/js/`: screens, 3D viewer and furniture shapes
- `test/`: automated tests

Libraries are pinned in `package.json` and served from this server. SheetJS comes from `@e965/xlsx`, a republished copy of SheetJS 0.20.3, because the `xlsx` package on npm stops at 0.18.5, which has known vulnerabilities.
