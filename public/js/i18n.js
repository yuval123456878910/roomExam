const he = {
  navRoom: 'חדר', navCatalog: 'קטלוג', switchLang: 'English',
  modeDemo: 'מצב הדגמה', modeTitle: 'מצב הדגמה',
  modeMissing: 'לא הוגדר מפתח Gemini בשרת, ולכן הסטים נבחרים לפי כללי צבע וסגנון פשוטים. כדי להפעיל את ה-AI, הוסיפו GEMINI_API_KEY בהגדרות Environment ב-Render.',
  modeBroken: 'מפתח Gemini שבשרת לא עובד: הוא שגוי, חסום או שאין גישה ל-Gemini כרגע. בינתיים הסטים נבחרים לפי כללי צבע וסגנון פשוטים. בדקו את GEMINI_API_KEY בהגדרות Environment ב-Render.',
  stageLabel: 'החדר בתלת-ממד', topView: 'מבט מלמעלה', resetView: 'איפוס מבט', shapesNote: 'צורות פשוטות במידות האמיתיות, לא דגמים מדויקים',
  no3d: 'הדפדפן לא מציג תלת-ממד. הסטים, המחירים והצעת המחיר עובדים כרגיל.',
  needCatalog: 'כדי לבנות סט צריך קודם קטלוג.', openCatalog: 'לקטלוג', building: 'מרכיבים שלושה סטים…',
  roomType: 'סוג החדר', living: 'סלון', bedroom: 'חדר שינה', dining: 'פינת אוכל', office: 'חדר עבודה', other: 'חדר אחר',
  roomName: 'שם החדר', roomNameExample: 'חדר ילדים', badName: 'כתבו איזה חדר זה.',
  length: 'אורך (ס״מ)', width: 'רוחב (ס״מ)', height: 'גובה (ס״מ)', wallColor: 'צבע הקירות', otherColor: 'צבע אחר', budget: 'תקציב כולל',
  styleHead: 'סגנון', building_: 'טוענים את הקטלוג…', style: 'סגנון מועדף', anyStyle: 'לא משנה', doorsWindows: 'דלתות וחלונות', addDoor: 'הוספת דלת', addWindow: 'הוספת חלון', door: 'דלת', window: 'חלון',
  fromCorner: 'מהפינה', openingWidth: 'רוחב', back: 'קיר אחורי', right: 'קיר ימני', left: 'קיר שמאלי', front: 'קיר קדמי', remove: 'הסרה',
  mustHave: 'פריטי חובה', choose: 'בחירה…', categories: 'קטגוריות', products: 'מוצרים', build: 'בניית שלושה סטים',
  sofa: 'ספה', armchair: 'כורסה', bed: 'מיטה', table: 'שולחן', chair: 'כיסא', cabinet: 'ארון או שידה', shelf: 'כוננית', lamp: 'מנורה', rug: 'שטיח',
  lowTable: 'שולחן סלון (גובה עד 62 ס״מ)', highTable: 'שולחן אוכל או עבודה (גובה מעל 62 ס״מ)',
  badLength: 'אורך בין 100 ל-2000 ס״מ.', badWidth: 'רוחב בין 100 ל-2000 ס״מ.', badHeight: 'גובה בין 180 ל-600 ס״מ.', badBudget: 'צריך להזין תקציב.', badOpening: 'דלת או חלון חורגים מהקיר.',
  editRoom: 'עריכת החדר', value: 'משתלם', balanced: 'מאוזן', premium: 'פרימיום', total: 'סה״כ', left_: 'נשאר', over: 'חריגה',
  budgetLow: 'התקציב נמוך מדי לריהוט הבסיסי של החדר. זה הסט הזול ביותר האפשרי, ב-{total}. חסרים {gap}.',
  tierLow: 'הריהוט הבסיסי עולה {total}, יותר מהתקרה של הסט הזה ({cap}). מוצג הסט הזול ביותר האפשרי.',
  noSpace: 'אין בקטלוג ריהוט בסיסי במלאי שנכנס יחד לחדר הזה. נסו להגדיל את החדר, להזיז דלת או להוסיף לקטלוג פריטים קטנים יותר.',
  missingKinds: 'חסרים בקטלוג פריטים חיוניים לחדר הזה, במלאי ובמידה מתאימה: {kinds}.',
  mustSkipped: 'לא נכללו פריטי חובה שאזלו מהמלאי או לא נכנסים לחדר: {names}.',
  aiFell: 'ה-AI לא החזיר סט תקין, ולכן חלק מהסטים נבחרו לפי כללי צבע וסגנון.', aiDown: 'Gemini לא זמין כרגע. הסטים נבחרו לפי כללי צבע וסגנון.',
  tight: 'בחלק מהמעברים נשארו פחות מ-70 ס״מ.', noRoomFor: 'אין מקום פנוי עבור {name}. הפריט מסומן באדום וצריך להזיז אותו.',
  overlap: 'מתנגש בפריט אחר', doorBlocked: 'חוסם דלת', outside: 'חורג מהחדר',
  swap: 'החלפה', rotate: 'סיבוב 90°', close: 'סגירה', addItem: 'הוספת פריט', quote: 'הצעת מחיר', screenshot: 'תמונת החדר', whatsapp: 'העתקה לוואטסאפ',
  less: 'פחות', more: 'עוד', showItem: 'הצגת {name} בחדר', emptySet: 'הסט ריק.', each: '{price} ליחידה',
  swapTitle: 'החלפת {name}', noSwap: 'אין בקטלוג פריט אחר מאותה קטגוריה, במלאי ובמידה שנכנסת לחדר.', pick: 'בחירה', add: 'הוספה', allCategories: 'כל הקטגוריות', noItems: 'אין פריטים מתאימים.', added: '{name} נוסף.',
  copied: 'הסיכום הועתק. אפשר להדביק בוואטסאפ.', copyFailed: 'הדפדפן חסם את ההעתקה. סמנו את הטקסט והעתיקו.', summary: 'סיכום לוואטסאפ', preparing: 'מכינים את הצעת המחיר…',
  quoteTitle: 'הצעת מחיר', qty: 'כמות', unitPrice: 'מחיר ליחידה', sum: 'סכום', roomLine: '{type}, {size} ס״מ',
  catalogTitle: 'קטלוג', emptyCatalog: 'העלו את קטלוג החנות', emptyCatalogText: 'קובץ Excel או CSV עם שם, תמונה, מחיר, מידות (רוחב×עומק×גובה בס״מ), צבע, סגנון ומלאי. הקטלוג נשמר רק בלשונית הזו.',
  upload: 'העלאת קטלוג', useSample: 'קטלוג לדוגמה', template: 'הורדת תבנית', sampleFile: 'הורדת הדוגמה', uploadPhotos: 'העלאת תמונות', search: 'חיפוש', buildRoom: 'לבניית חדר',
  mapTitle: 'התאמת עמודות', field: 'שדה', column: 'עמודה בקובץ', example: 'דוגמה', notInFile: 'לא קיים בקובץ', import: 'ייבוא', cancel: 'ביטול', needColumns: 'צריך לבחור עמודה עבור: {fields}.',
  name: 'שם', photo: 'תמונה', price: 'מחיר', size: 'מידות', color: 'צבע', stock: 'מלאי', category: 'קטגוריה', sizeHead: 'מידות (ס״מ)',
  badFile: 'לא הצלחנו לקרוא את הקובץ. העלו קובץ ‎.xlsx או ‎.csv.', bigFile: 'הקובץ גדול מ-10MB.', noRows: 'לא נמצאו שורות בקובץ.', tooManyRows: 'אפשר לייבא עד 2,000 שורות. נקראו 2,000 הראשונות.',
  invalidRows: 'שורות שלא יובאו: {n}', row: 'שורה {n}', noName: 'ללא שם',
  name_missing: 'חסר שם', price_missing: 'חסר מחיר', price_invalid: 'המחיר לא תקין', size_missing: 'חסרות מידות', size_invalid: 'המידות לא בפורמט רוחב×עומק×גובה', size_range: 'מידה גדולה מ-1000 ס״מ, אולי נרשם במ״מ', stock_missing: 'חסר מלאי', stock_invalid: 'המלאי לא מספר שלם',
  suggesting: 'מזהים קטגוריות…', suggested: 'הקטגוריות המודגשות הן הצעה לפי השם והתמונה. כדאי לעבור עליהן ולתקן.', unset: 'פריטים בלי קטגוריה: {n}. הם לא ייכנסו לסטים.', chooseCategory: 'בחרו קטגוריה',
  photosMatched: 'תמונות שהותאמו למוצרים: {n}.', photosUnmatched: 'לא נמצא מוצר עבור: {names}.', photosFailed: 'לא ניתן לקרוא: {names}.', storageFull: 'אין מקום לשמור את כל התמונות בלשונית. אחרי רענון הדף צריך להעלות אותן שוב.',
  photosMissing: 'תמונות שחסרות או לא נטענו: {n}', photosMissingHint: 'העלו קבצים ששמם זהה לשם בעמודת התמונה.', showMore: 'עוד מוצרים', noMatch: 'אין מוצרים שמתאימים לחיפוש.', replaceSheet: 'קובץ אחר', serverError: 'השרת לא הצליח לטפל בבקשה.',
  floorColor: 'צבע הרצפה', roomColors: 'צבעי החדר', done: 'סיום', colorIdeas: 'מתאים לריהוט', colorWish: 'מה הלקוח אוהב?', askAi: 'הצעות מה-AI', thinking: 'חושב…',
  colorsDown: 'ה-AI לא החזיר צבעים כרגע. אפשר לבחור צבע ידנית.', tooMany: 'יותר מדי בקשות. נסו שוב בעוד כמה דקות.',
  needAiMissing: 'לזה צריך את ה-AI, ולא הוגדר מפתח Gemini בשרת. הוסיפו GEMINI_API_KEY בהגדרות Environment ב-Render.', needAiBroken: 'לזה צריך את ה-AI, ומפתח Gemini שבשרת לא עובד כרגע. בדקו את GEMINI_API_KEY בהגדרות Environment ב-Render.',
  readingPage: 'קוראים את דף המוצר…', pageClosed: 'לא הצלחנו לקרוא את הדף. העתיקו את הפרטים מאתר החנות:', itemName: 'שם המוצר', itemNeedsName: 'צריך למלא שם, מחיר ומידות בס״מ.', shapePhoto: 'תמונת המוצר, לצורה מדויקת יותר',
  shaping: 'בונים את הרהיט בתלת-ממד…', plainShape: 'לא הצלחנו לבנות את צורת המוצר, ולכן מוצגת צורה כללית במידות הנכונות.', photoUnreadable: 'לא הצלחנו לקרוא את התמונה. נסו קובץ אחר.',
  searchOnline: 'חיפוש באינטרנט', onlineQuery: 'מה מחפשים? אפשר גם להדביק קישור למוצר', searchingOnline: 'מחפשים בחנויות באינטרנט…', noOnline: 'לא נמצאו מוצרים עם קישור לחנות. נסו לתאר אחרת.', noPrice: 'לא נמצא מחיר', noSize: 'לא נמצאו מידות מלאות',
  onlineDown: 'החיפוש באינטרנט לא זמין כרגע. ייתכן שמפתח Gemini לא כולל חיפוש Google, או שהמכסה נגמרה. אפשר להדביק קישור למוצר במקום.', onlineLimit: 'הגעתם למגבלת החיפושים. נסו שוב מאוחר יותר.',
  checkPage: 'ה-AI קרא את הפרטים, והוא יכול לטעות. בדקו מחיר, מידות ומלאי באתר החנות:', itemPrice: 'מחיר (₪)', depth: 'עומק (ס״מ)', itemNeeds: 'צריך למלא מחיר ומידות בס״מ.', itemTooBig: 'הפריט לא נכנס לחדר.',
  unsaidBoth: 'לא ציינתם מידות ותקציב, ולכן השתמשנו במה שבטופס: {size} ס״מ, {budget}.',
  extrasNoRoom: 'אין מקום בחדר גם בשביל: {names}.',
  illustration: 'לא מהקטלוג, מוצג להמחשה ולא כלול במחיר: {names}.', notPriced: 'להמחשה בלבד',
  unlimited: 'מלאי ללא הגבלה', useUnlimited: 'בנייה עם מלאי ללא הגבלה', inStock: 'במלאי: {have}',
  fullWall: 'קיר שלם', inMiddle: 'באמצע החדר', nearTable: 'ליד השולחן', seat: 'כיסא', short_none: 'אין בקטלוג פריט במלאי שנכנס לחדר מסוג {kind}.', short_stock: 'ביקשתם יותר פריטים מסוג {kind} ממה שיש במלאי. במלאי: {have}.', short_budget: 'התקציב לא מספיק לכל הפריטים שביקשתם מסוג {kind}.', findMore: 'חיפוש {kind} באינטרנט',
  describeRoom: 'תארו את החדר וה-AI ייצור אותו', describeExample: 'למשל: סלון 5 על 4 מטר, רגוע ובהיר, עם ספה גדולה ושטיח, עד 12,000 ₪', createRoom: 'יצירת החדר עם AI', planning: 'ה-AI קורא את התיאור…',
  planDown: 'ה-AI לא הצליח לקרוא את התיאור כרגע. נסו שוב, או מלאו את הטופס.', unsaidSize: 'לא ציינתם מידות, ולכן השתמשנו במידות שבטופס: {size} ס״מ.', unsaidBudget: 'לא ציינתם תקציב, ולכן השתמשנו בתקציב שבטופס: {budget}.',
};

const en = {
  navRoom: 'Room', navCatalog: 'Catalog', switchLang: 'עברית',
  modeDemo: 'Demo mode', modeTitle: 'Demo mode',
  modeMissing: 'The server has no Gemini key, so sets are picked with simple colour and style rules. To turn the AI on, add GEMINI_API_KEY under Environment in Render.',
  modeBroken: 'The Gemini key on the server is not working: it is wrong, blocked, or Gemini cannot be reached right now. Until then, sets are picked with simple colour and style rules. Check GEMINI_API_KEY under Environment in Render.',
  stageLabel: 'The room in 3D', topView: 'Top view', resetView: 'Reset view', shapesNote: 'Simple shapes at the real dimensions, not exact models',
  no3d: 'This browser cannot show 3D. Sets, prices and quotes still work.',
  needCatalog: 'Add a catalog first, then build a set.', openCatalog: 'Open catalog', building: 'Putting three sets together…',
  roomType: 'Room type', living: 'Living room', bedroom: 'Bedroom', dining: 'Dining room', office: 'Office', other: 'Another room',
  roomName: 'Room name', roomNameExample: 'Children’s room', badName: 'Write which room this is.',
  length: 'Length (cm)', width: 'Width (cm)', height: 'Height (cm)', wallColor: 'Wall colour', otherColor: 'Other colour', budget: 'Total budget',
  styleHead: 'Style', building_: 'Loading the catalog…', style: 'Preferred style', anyStyle: 'Any', doorsWindows: 'Doors and windows', addDoor: 'Add door', addWindow: 'Add window', door: 'Door', window: 'Window',
  fromCorner: 'From corner', openingWidth: 'Width', back: 'Back wall', right: 'Right wall', left: 'Left wall', front: 'Front wall', remove: 'Remove',
  mustHave: 'Must-have items', choose: 'Choose…', categories: 'Categories', products: 'Products', build: 'Build three sets',
  sofa: 'Sofa', armchair: 'Armchair', bed: 'Bed', table: 'Table', chair: 'Chair', cabinet: 'Cabinet', shelf: 'Shelf', lamp: 'Lamp', rug: 'Rug',
  lowTable: 'coffee table (up to 62 cm high)', highTable: 'dining table or desk (over 62 cm high)',
  badLength: 'Length must be 100 to 2000 cm.', badWidth: 'Width must be 100 to 2000 cm.', badHeight: 'Height must be 180 to 600 cm.', badBudget: 'Enter a budget.', badOpening: 'A door or window runs past its wall.',
  editRoom: 'Edit room', value: 'Value', balanced: 'Balanced', premium: 'Premium', total: 'Total', left_: 'Left', over: 'Over by',
  budgetLow: 'The budget is too low for the essentials of this room. This is the cheapest possible set, at {total}. It is {gap} short.',
  tierLow: 'The essentials cost {total}, more than this set’s limit of {cap}. Showing the cheapest possible set.',
  noSpace: 'No in-stock essentials in the catalog fit this room together. Try a larger room, move a door, or add smaller items to the catalog.',
  missingKinds: 'The catalog lacks essentials for this room, in stock and at a size that fits: {kinds}.',
  mustSkipped: 'Must-have items left out because they are out of stock or do not fit: {names}.',
  aiFell: 'The AI did not return a valid set, so some sets were picked with colour and style rules.', aiDown: 'Gemini is not available right now. The sets were picked with colour and style rules.',
  tight: 'Some walking paths are under 70 cm.', noRoomFor: 'There is no free spot for {name}. It is shown in red, move it to a clear place.',
  overlap: 'Collides with another item', doorBlocked: 'Blocks a door', outside: 'Outside the room',
  swap: 'Swap', rotate: 'Rotate 90°', close: 'Close', addItem: 'Add item', quote: 'Quote', screenshot: '3D screenshot', whatsapp: 'Copy for WhatsApp',
  less: 'Fewer', more: 'More', showItem: 'Show {name} in the room', emptySet: 'This set is empty.', each: '{price} each',
  swapTitle: 'Swap {name}', noSwap: 'The catalog has no other in-stock item in this category that fits the room.', pick: 'Choose', add: 'Add', allCategories: 'All categories', noItems: 'No matching items.', added: '{name} added.',
  copied: 'Summary copied. Paste it in WhatsApp.', copyFailed: 'The browser blocked copying. Select the text and copy it.', summary: 'WhatsApp summary', preparing: 'Preparing the quote…',
  quoteTitle: 'Quote', qty: 'Qty', unitPrice: 'Unit price', sum: 'Amount', roomLine: '{type}, {size} cm',
  catalogTitle: 'Catalog', emptyCatalog: 'Upload the shop’s catalog', emptyCatalogText: 'An Excel or CSV file with name, photo, price, size (width×depth×height in cm), color, style and stock. The catalog stays in this browser tab only.',
  upload: 'Upload catalog', useSample: 'Sample catalog', template: 'Download template', sampleFile: 'Download sample', uploadPhotos: 'Upload photos', search: 'Search', buildRoom: 'Build a room',
  mapTitle: 'Match columns', field: 'Field', column: 'Column in file', example: 'Example', notInFile: 'Not in file', import: 'Import', cancel: 'Cancel', needColumns: 'Choose a column for: {fields}.',
  name: 'Name', photo: 'Photo', price: 'Price', size: 'Size', color: 'Color', stock: 'Stock', category: 'Category', sizeHead: 'Size (cm)',
  badFile: 'This file could not be read. Upload an .xlsx or .csv file.', bigFile: 'The file is larger than 10 MB.', noRows: 'No rows were found in the file.', tooManyRows: 'Up to 2,000 rows can be imported. The first 2,000 were read.',
  invalidRows: 'Rows not imported: {n}', row: 'Row {n}', noName: 'no name',
  name_missing: 'name is missing', price_missing: 'price is missing', price_invalid: 'price is not valid', size_missing: 'size is missing', size_invalid: 'size is not width×depth×height', size_range: 'a dimension is over 1000 cm, maybe it is in mm', stock_missing: 'stock is missing', stock_invalid: 'stock is not a whole number',
  suggesting: 'Suggesting categories…', suggested: 'Highlighted categories are suggestions based on the name and photo. Check them and correct any mistakes.', unset: 'Items without a category: {n}. They will be left out of sets.', chooseCategory: 'Choose category',
  photosMatched: 'Photos matched to products: {n}.', photosUnmatched: 'No product found for: {names}.', photosFailed: 'Could not read: {names}.', storageFull: 'This tab has no space to keep all the photos. After a page refresh you will need to upload them again.',
  photosMissing: 'Photos missing or not loaded: {n}', photosMissingHint: 'Upload files named exactly as in the photo column.', showMore: 'More products', noMatch: 'No products match the search.', replaceSheet: 'Another file', serverError: 'The server could not handle the request.',
  floorColor: 'Floor colour', roomColors: 'Room colours', done: 'Done', colorIdeas: 'Goes with the furniture', colorWish: 'What does the customer like?', askAi: 'Ask the AI', thinking: 'Thinking…',
  colorsDown: 'The AI did not return colours. You can still choose one yourself.', tooMany: 'Too many requests. Try again in a few minutes.',
  needAiMissing: 'This needs the AI, and the server has no Gemini key. Add GEMINI_API_KEY under Environment in Render.', needAiBroken: 'This needs the AI, and the Gemini key on the server is not working right now. Check GEMINI_API_KEY under Environment in Render.',
  readingPage: 'Reading the product page…', pageClosed: 'The page could not be read. Copy the details from the shop’s site:', itemName: 'Product name', itemNeedsName: 'Fill in the name, the price and the size in cm.', shapePhoto: 'Product photo, for a closer shape',
  shaping: 'Building the furniture in 3D…', plainShape: 'The product’s shape could not be built, so a general shape at the right size is shown.', photoUnreadable: 'This photo could not be read. Try another file.',
  searchOnline: 'Search online', onlineQuery: 'What are you looking for? You can also paste a product link', searchingOnline: 'Searching online shops…', noOnline: 'No products with a shop link were found. Try describing it differently.', noPrice: 'No price found', noSize: 'Full size not found',
  onlineDown: 'Online search is not available right now. The Gemini key may not include Google Search, or its quota is used up. You can paste a product link instead.', onlineLimit: 'The search limit was reached. Try again later.',
  checkPage: 'The AI read these details and can be wrong. Check price, size and stock on the shop’s page:', itemPrice: 'Price (₪)', depth: 'Depth (cm)', itemNeeds: 'Fill in the price and the size in cm.', itemTooBig: 'This item does not fit the room.',
  unsaidBoth: 'You did not give a size or a budget, so the ones in the form were used: {size} cm, {budget}.',
  extrasNoRoom: 'There is no room left for: {names}.',
  illustration: 'Not from the catalog, shown for illustration and not in the price: {names}.', notPriced: 'Illustration only',
  unlimited: 'Unlimited supply', useUnlimited: 'Build with unlimited supply', inStock: 'In stock: {have}',
  fullWall: 'full wall', inMiddle: 'in the middle', nearTable: 'near the table', seat: 'Chair', short_none: 'The catalog has nothing in stock that fits the room of this kind: {kind}.', short_stock: 'You asked for more than the shop has in stock: {kind}. In stock: {have}.', short_budget: 'The budget does not cover everything you asked for of this kind: {kind}.', findMore: 'Search online: {kind}',
  describeRoom: 'Describe the room and the AI will create it', describeExample: 'For example: a calm, bright 5 by 4 metre living room with a large sofa and a rug, up to ₪12,000', createRoom: 'Create room with AI', planning: 'The AI is reading the description…',
  planDown: 'The AI could not read the description right now. Try again, or fill in the form.', unsaidSize: 'You did not give a size, so the size in the form was used: {size} cm.', unsaidBudget: 'You did not give a budget, so the budget in the form was used: {budget}.',
};

const words = { he, en };
export let lang = 'he';
try {
  if (localStorage.getItem('rsb-lang') === 'en') lang = 'en';
} catch { /* storage can be blocked */ }

export function t(key, values = {}) {
  return (words[lang][key] ?? key).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
}

export function applyLanguage(next = lang) {
  lang = next;
  try {
    localStorage.setItem('rsb-lang', lang);
  } catch { /* storage can be blocked */ }
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
  for (const n of document.querySelectorAll('[data-i18n]')) n.textContent = t(n.dataset.i18n);
  for (const n of document.querySelectorAll('[data-i18n-label]')) n.setAttribute('aria-label', t(n.dataset.i18nLabel));
  for (const n of document.querySelectorAll('[data-lang-toggle]')) {
    n.textContent = t('switchLang');
    n.lang = lang === 'he' ? 'en' : 'he';
  }
}

export const missingKeys = () => [...Object.keys(he).filter((k) => !(k in en)), ...Object.keys(en).filter((k) => !(k in he))];
