// The words an exporter writes itself, such as Author and Table of Contents, in the language of #+LANGUAGE. The translations were written for this project;
// no table of Emacs or Org was used. An entry that is empty here is written in English.

const KEYS = ['Author', 'Date', 'Created', 'Table of Contents', 'List of Tables', 'List of Listings', 'Table', 'Figure', 'Listing', 'Equation', 'Footnotes', 'References',
  'See section %s', 'See table %s', 'See figure %s', 'See listing %s', 'Continued from previous page', 'Continued on next page', 'Unknown reference'];

/** For each language, the words in the order of KEYS. */
const WORDS = {
  ar: 'المؤلف|التاريخ|تاريخ الإنشاء|جدول المحتويات|قائمة الجداول|قائمة البرامج|جدول|شكل|برنامج|معادلة|الحواشي|المراجع|انظر القسم %s|انظر الجدول %s|انظر الشكل %s|انظر البرنامج %s|تابع من الصفحة السابقة|يتبع في الصفحة التالية|مرجع غير معروف',
  ca: 'Autor|Data|Creat|Índex|Índex de taules|Índex de llistats|Taula|Figura|Llistat|Equació|Notes a peu de pàgina|Referències|Vegeu la secció %s|Vegeu la taula %s|Vegeu la figura %s|Vegeu el llistat %s|Ve de la pàgina anterior|Continua a la pàgina següent|Referència desconeguda',
  cs: 'Autor|Datum|Vytvořeno|Obsah|Seznam tabulek|Seznam výpisů|Tabulka|Obrázek|Výpis|Rovnice|Poznámky pod čarou|Literatura|Viz oddíl %s|Viz tabulka %s|Viz obrázek %s|Viz výpis %s|Pokračování z předchozí strany|Pokračování na další straně|Neznámý odkaz',
  da: 'Forfatter|Dato|Oprettet|Indhold|Tabeller|Programmer|Tabel|Figur|Program|Ligning|Fodnoter|Litteratur|Se afsnit %s|Se tabel %s|Se figur %s|Se program %s|Fortsat fra forrige side|Fortsættes på næste side|Ukendt reference',
  de: 'Autor|Datum|Erstellt am|Inhaltsverzeichnis|Tabellenverzeichnis|Programmlistingverzeichnis|Tabelle|Abbildung|Programmlisting|Gleichung|Fußnoten|Quellen|Siehe Abschnitt %s|Siehe Tabelle %s|Siehe Abbildung %s|Siehe Programmlisting %s|Fortsetzung von vorheriger Seite|Fortsetzung auf nächster Seite|Unbekannter Verweis',
  eo: 'Aŭtoro|Dato|Kreita|Enhavo|Listo de tabeloj|Listo de programoj|Tabelo|Figuro|Programo|Ekvacio|Piednotoj|Referencoj|Vidu sekcion %s|Vidu tabelon %s|Vidu figuron %s|Vidu programon %s|Daŭrigo de la antaŭa paĝo|Daŭrigota sur la sekva paĝo|Nekonata referenco',
  es: 'Autor|Fecha|Creado|Índice|Índice de tablas|Índice de listados|Tabla|Figura|Listado|Ecuación|Notas al pie de página|Referencias|Véase la sección %s|Véase la tabla %s|Véase la figura %s|Véase el listado %s|Continúa de la página anterior|Continúa en la página siguiente|Referencia desconocida',
  et: 'Autor|Kuupäev|Loodud|Sisukord|Tabelite loend|Programmide loend|Tabel|Joonis|Programm|Võrrand|Allmärkused|Viited|Vaata jaotist %s|Vaata tabelit %s|Vaata joonist %s|Vaata programmi %s|Algus eelmisel lehel|Jätkub järgmisel lehel|Tundmatu viide',
  fa: 'نویسنده|تاریخ|ایجاد شده در|فهرست مطالب|فهرست جدول‌ها|فهرست برنامه‌ها|جدول|شکل|برنامه|معادله|پانوشت‌ها|منابع|بخش %s را ببینید|جدول %s را ببینید|شکل %s را ببینید|برنامهٔ %s را ببینید|ادامه از صفحهٔ قبل|ادامه در صفحهٔ بعد|ارجاع ناشناخته',
  fi: 'Tekijä|Päivämäärä|Luotu|Sisällysluettelo|Taulukot|Ohjelmalistaukset|Taulukko|Kuva|Ohjelmalistaus|Yhtälö|Alaviitteet|Lähteet|Katso luku %s|Katso taulukko %s|Katso kuva %s|Katso ohjelmalistaus %s|Jatkoa edelliseltä sivulta|Jatkuu seuraavalla sivulla|Tuntematon viite',
  fr: 'Auteur|Date|Créé le|Table des matières|Liste des tableaux|Liste des programmes|Tableau|Figure|Programme|Équation|Notes de bas de page|Références|Voir la section %s|Voir le tableau %s|Voir la figure %s|Voir le programme %s|Suite de la page précédente|Suite à la page suivante|Référence inconnue',
  hu: 'Szerző|Dátum|Készült|Tartalomjegyzék|Táblázatok jegyzéke|Programlisták jegyzéke|Táblázat|Ábra|Programlista|Egyenlet|Lábjegyzetek|Hivatkozások|Lásd: %s. szakasz|Lásd: %s. táblázat|Lásd: %s. ábra|Lásd: %s. programlista|Folytatás az előző oldalról|Folytatás a következő oldalon|Ismeretlen hivatkozás',
  is: 'Höfundur|Dagsetning|Búið til|Efnisyfirlit|Töfluskrá|Forritaskrá|Tafla|Mynd|Forrit|Jafna|Neðanmálsgreinar|Heimildir|Sjá kafla %s|Sjá töflu %s|Sjá mynd %s|Sjá forrit %s|Framhald af fyrri síðu|Framhald á næstu síðu|Óþekkt tilvísun',
  it: 'Autore|Data|Creato|Indice|Elenco delle tabelle|Elenco dei listati|Tabella|Figura|Listato|Equazione|Note a piè di pagina|Riferimenti|Vedi sezione %s|Vedi tabella %s|Vedi figura %s|Vedi listato %s|Continua dalla pagina precedente|Continua alla pagina successiva|Riferimento sconosciuto',
  ja: '著者|日付|作成日|目次|表目次|ソースコード目次|表|図|ソースコード|数式|脚注|参考文献|%s 節を参照|表 %s を参照|図 %s を参照|ソースコード %s を参照|前ページからの続き|次ページへ続く|不明な参照',
  nl: 'Auteur|Datum|Gemaakt op|Inhoudsopgave|Lijst van tabellen|Lijst van programma’s|Tabel|Figuur|Programma|Vergelijking|Voetnoten|Referenties|Zie paragraaf %s|Zie tabel %s|Zie figuur %s|Zie programma %s|Vervolg van vorige pagina|Vervolg op volgende pagina|Onbekende verwijzing',
  no: 'Forfatter|Dato|Opprettet|Innhold|Tabeller|Programmer|Tabell|Figur|Program|Ligning|Fotnoter|Referanser|Se avsnitt %s|Se tabell %s|Se figur %s|Se program %s|Fortsatt fra forrige side|Fortsetter på neste side|Ukjent referanse',
  nn: 'Forfattar|Dato|Oppretta|Innhald|Tabellar|Program|Tabell|Figur|Program|Likning|Fotnotar|Referansar|Sjå avsnitt %s|Sjå tabell %s|Sjå figur %s|Sjå program %s|Framhald frå førre side|Held fram på neste side|Ukjend referanse',
  pl: 'Autor|Data|Utworzono|Spis treści|Spis tabel|Spis listingów|Tabela|Rysunek|Listing|Równanie|Przypisy|Bibliografia|Zobacz sekcję %s|Zobacz tabelę %s|Zobacz rysunek %s|Zobacz listing %s|Ciąg dalszy z poprzedniej strony|Ciąg dalszy na następnej stronie|Nieznane odwołanie',
  pt: 'Autor|Data|Criado em|Índice|Lista de tabelas|Lista de listagens|Tabela|Figura|Listagem|Equação|Notas de rodapé|Referências|Ver secção %s|Ver tabela %s|Ver figura %s|Ver listagem %s|Continuação da página anterior|Continua na página seguinte|Referência desconhecida',
  pt_BR: 'Autor|Data|Criado em|Sumário|Lista de tabelas|Lista de listagens|Tabela|Figura|Listagem|Equação|Notas de rodapé|Referências|Ver seção %s|Ver tabela %s|Ver figura %s|Ver listagem %s|Continuação da página anterior|Continua na próxima página|Referência desconhecida',
  ro: 'Autor|Data|Creat|Cuprins|Lista tabelelor|Lista programelor|Tabel|Figura|Program|Ecuația|Note de subsol|Bibliografie|Vezi secțiunea %s|Vezi tabelul %s|Vezi figura %s|Vezi programul %s|Continuare de pe pagina anterioară|Continuare pe pagina următoare|Referință necunoscută',
  ru: 'Автор|Дата|Создано|Содержание|Список таблиц|Список листингов|Таблица|Рисунок|Листинг|Уравнение|Сноски|Литература|См. раздел %s|См. таблицу %s|См. рисунок %s|См. листинг %s|Продолжение с предыдущей страницы|Продолжение на следующей странице|Неизвестная ссылка',
  sl: 'Avtor|Datum|Ustvarjeno|Kazalo|Seznam tabel|Seznam programov|Tabela|Slika|Program|Enačba|Opombe|Viri|Glej razdelek %s|Glej tabelo %s|Glej sliko %s|Glej program %s|Nadaljevanje s prejšnje strani|Nadaljevanje na naslednji strani|Neznan sklic',
  sv: 'Författare|Datum|Skapad|Innehåll|Tabeller|Programlistningar|Tabell|Figur|Programlistning|Ekvation|Fotnoter|Referenser|Se avsnitt %s|Se tabell %s|Se figur %s|Se programlistning %s|Fortsättning från föregående sida|Fortsätter på nästa sida|Okänd referens',
  tr: 'Yazar|Tarih|Oluşturulma|İçindekiler|Tablolar listesi|Program listesi|Tablo|Şekil|Program|Denklem|Dipnotlar|Kaynaklar|Bkz. bölüm %s|Bkz. tablo %s|Bkz. şekil %s|Bkz. program %s|Önceki sayfadan devam|Sonraki sayfada devam ediyor|Bilinmeyen başvuru',
  uk: 'Автор|Дата|Створено|Зміст|Список таблиць|Список лістингів|Таблиця|Рисунок|Лістинг|Рівняння|Примітки|Література|Див. розділ %s|Див. таблицю %s|Див. рисунок %s|Див. лістинг %s|Продовження з попередньої сторінки|Продовження на наступній сторінці|Невідоме посилання',
  'zh-CN': '作者|日期|创建于|目录|表格目录|代码目录|表|图|代码|公式|脚注|参考文献|参见第 %s 节|参见表 %s|参见图 %s|参见代码 %s|接上页|续下页|未知引用',
  'zh-TW': '作者|日期|建立於|目錄|表格目錄|程式碼目錄|表|圖|程式碼|公式|註腳|參考文獻|參見第 %s 節|參見表 %s|參見圖 %s|參見程式碼 %s|接上頁|續下頁|未知的參照',
};
WORDS.nb = WORDS.no; // nb and no are both Norwegian Bokmål

const table = new Map(Object.entries(WORDS).map(([lang, words]) => [lang, new Map(words.split('|').map((w, i) => [KEYS[i], w]))]));
/** How letters are written where the encoding does not have them. An accent is left out, except as the language itself does it: German writes ae for ä, and Danish and Norwegian aa for å. */
const PLAIN = { ß: 'ss', æ: 'ae', Æ: 'Ae', ø: 'oe', Ø: 'Oe', ð: 'd', þ: 'th', Þ: 'Th', ı: 'i', ł: 'l', Ł: 'L', '’': "'" };
const AA = { å: 'aa', Å: 'Aa' };
const BY_LANGUAGE = { de: { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue' }, da: AA, no: AA, nb: AA, nn: AA };
const LATIN = /^[\u0000-\u024f\u2019]*$/;
const fold = (text, most, lang) => [...text].map((c) => (c.codePointAt(0) <= most ? c : BY_LANGUAGE[lang]?.[c] ?? PLAIN[c] ?? c.normalize('NFD')[0])).join('');

/** The text of `key` in `lang` for an encoding ('ascii', 'latin-1', 'utf-8' or 'html'); the key itself, which is English, when there is none, or when the encoding has no letters for it. */
export function translate(key, lang, encoding) {
  const words = table.get(lang);
  if (!words) return key;
  const colon = lang === 'fr' ? ' :' : ':'; // French has a space before a colon
  const numbered = /^(Table|Figure|Listing) %d:$/.exec(key);
  const text = numbered ? `${words.get(numbered[1])} %d${colon}` : key === '%e %n: %c' ? `%e %n${colon} %c` : words.get(key) || key;
  if (encoding === 'utf-8' || encoding === 'html') return text;
  return LATIN.test(text) ? fold(text, encoding === 'latin-1' ? 255 : 127, lang) : key;
}
