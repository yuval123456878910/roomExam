// 30 made-up products for trying the app. The pictures are renders of the app's own shapes.
const rows = `
sofa-3-linen|ספה תלת מושבית נועם|Noam 3-seat sofa|3490|220x92x82|בז'|Beige|סקנדינבי|Scandinavian|4|sofa
sofa-2-grey|ספה דו מושבית גל|Gal 2-seat sofa|1890|158x86x80|אפור|Gray|מודרני|Modern|7|sofa
sofa-green|ספת קטיפה ליאור|Lior velvet sofa|5290|235x96x78|ירוק|Green|מודרני|Modern|2|sofa
sofa-camel|ספת עור שדה|Sadeh leather sofa|7450|228x98x84|קאמל|Camel|תעשייתי|Industrial|1|sofa
armchair-terracotta|כורסת אורי|Uri armchair|1290|78x82x84|טרקוטה|Terracotta|מודרני|Modern|5|armchair
armchair-oak|כורסת קריאה תמר|Tamar reading chair|1650|72x80x92|שמנת|Cream|סקנדינבי|Scandinavian|3|armchair
bed-160-oak|מיטה זוגית אלון|Alon double bed|2990|166x210x105|אלון|Oak|סקנדינבי|Scandinavian|3|bed
bed-160-grey|מיטה מרופדת ענבר|Inbar upholstered bed|3890|172x215x118|אפור כהה|Dark gray|מודרני|Modern|2|bed
bed-90|מיטת יחיד רותם|Rotem single bed|1190|96x200x80|לבן|White|מודרני|Modern|6|bed
table-coffee-oak|שולחן סלון ארז|Erez coffee table|890|110x60x42|אלון|Oak|סקנדינבי|Scandinavian|6|table
table-coffee-walnut|שולחן סלון נגב|Negev coffee table|1390|120x70x38|אגוז|Walnut|מודרני|Modern|3|table
table-coffee-small|שולחן צד פלג|Peleg side table|340|50x50x50|שחור|Black|תעשייתי|Industrial|10|table
table-dining-oak|שולחן אוכל כרמל|Carmel dining table|2790|180x90x75|אלון|Oak|סקנדינבי|Scandinavian|3|table
table-dining-small|שולחן אוכל בוסתן|Bustan dining table|1290|120x75x75|לבן|White|מודרני|Modern|4|table
desk-oak|שולחן כתיבה ניצן|Nitzan desk|1150|130x60x74|אלון|Oak|סקנדינבי|Scandinavian|5|table
desk-black|שולחן עבודה פורט|Port work desk|1890|160x70x75|אגוז|Walnut|תעשייתי|Industrial|2|table
chair-oak|כיסא אוכל ליבנה|Livne dining chair|390|46x52x80|אלון|Oak|סקנדינבי|Scandinavian|18|chair
chair-black|כיסא אוכל רשת|Reshet dining chair|290|45x50x82|שחור|Black|תעשייתי|Industrial|24|chair
chair-blush|כיסא מרופד שקד|Shaked padded chair|560|50x56x84|ורוד עתיק|Dusty pink|מודרני|Modern|8|chair
cabinet-tv|מזנון טלוויזיה אופק|Ofek TV cabinet|1690|180x42x50|אלון|Oak|סקנדינבי|Scandinavian|4|cabinet
cabinet-dresser|קומודה מגדל|Migdal dresser|1490|110x48x86|לבן|White|מודרני|Modern|3|cabinet
cabinet-wardrobe|ארון הזזה חרמון|Hermon wardrobe|3290|160x60x210|לבן|White|מודרני|Modern|2|cabinet
nightstand-oak|שידת לילה אגם|Agam nightstand|420|46x40x52|אלון|Oak|סקנדינבי|Scandinavian|9|cabinet
shelf-oak|כוננית ספרים יער|Yaar bookcase|990|80x32x180|אלון|Oak|סקנדינבי|Scandinavian|5|shelf
shelf-black|כוננית ברזל נמל|Namal iron shelf|1240|100x35x175|שחור|Black|תעשייתי|Industrial|0|shelf
lamp-floor|מנורת עמידה קשת|Keshet floor lamp|590|40x40x155|שמנת|Cream|מודרני|Modern|7|lamp
lamp-table|מנורת שולחן חול|Hol table lamp|240|26x26x44|טרקוטה|Terracotta|סקנדינבי|Scandinavian|12|lamp
rug-large|שטיח צמר דיונה|Dyuna wool rug|1980|300x200x1.5|שמנת|Cream|סקנדינבי|Scandinavian|3|rug
rug-medium|שטיח כותנה חוף|Hof cotton rug|690|230x160x1|אפור בהיר|Light gray|מודרני|Modern|6|rug
rug-red|שטיח ארוג אדמה|Adama woven rug|1190|240x170x1|בורדו|Burgundy|בוהו|Boho|2|rug`
  .trim().split('\n').map((r) => r.split('|'));

const HEAD = {
  he: ['שם', 'תמונה', 'מחיר', 'מידות', 'צבע', 'סגנון', 'מלאי', 'קטגוריה'],
  en: ['name', 'photo', 'price', 'size', 'color', 'style', 'stock', 'category'],
};
const CATEGORY_HE = { sofa: 'ספה', armchair: 'כורסה', bed: 'מיטה', table: 'שולחן', chair: 'כיסא', cabinet: 'ארון', shelf: 'כוננית', lamp: 'מנורה', rug: 'שטיח' };

export function sampleSheet(lang, count = rows.length) {
  const he = lang === 'he';
  return [
    HEAD[lang],
    ...rows.slice(0, count).map(([file, nameHe, nameEn, price, size, colorHe, colorEn, styleHe, styleEn, stock, category]) => [
      he ? nameHe : nameEn, `${file}.jpg`, Number(price), size, he ? colorHe : colorEn, he ? styleHe : styleEn, Number(stock), he ? CATEGORY_HE[category] : category,
    ]),
  ];
}

export async function samplePhotoFiles() {
  const files = await Promise.all(
    rows.map(async ([file]) => {
      const res = await fetch(`/samples/${file}.jpg`).catch(() => null);
      return res?.ok ? new File([await res.blob()], `${file}.jpg`, { type: 'image/jpeg' }) : null;
    }),
  );
  return files.filter(Boolean);
}
