// What people say to Claude, and what Claude says back, in many languages. To teach it another one, add its words to
// the lists, a line per language. Text is matched and thrown away: only a counter ever goes up (track.ts).

/** One pattern out of a list with a line per language. */
const any = (list: string) => list.trim().replace(/\s*\n\s*/g, '|')

/** `spaced`: whole words, in lower case. `joined`: found anywhere, for scripts that put no spaces between words. */
const words = (spaced: string, joined = '') =>
  new RegExp(String.raw`(?<![\p{L}\p{N}_])(?:${any(spaced)})(?![\p{L}\p{N}_])${joined && '|' + any(joined)}`, 'u')

// ---- a prompt, in lower case ----------------------------------------------------------------

export const PLEASE = words(
  String.raw`
    please|pls|plz
    proszę|prosze
    bitte
    por favor|porfa
    s['’]il (?:vous|te) pla[iî]t|stp|svp
    per favore|per piacere
    alsjeblieft|alstublieft|aub
    snälla
    vær så snill
    lütfen|lutfen
    prosím|prosim
    kérlek|légyszi
    molim
    vă rog|va rog|te rog
    làm ơn
    tolong
    пожалуйста|плиз
    будь ласка
    моля
    παρακαλώ
    من فضلك|لو سمحت
    בבקשה`,
  'お願い|ください|请你|请帮|麻烦你|麻煩你|주세요|부탁|कृपया|กรุณา',
)

export const THANKS = words(
  String.raw`
    thanks|thank you|thank u|thx|tysm
    dzięki|dzieki|dziękuję|dziekuje
    danke|vielen dank
    gracias
    merci
    grazie
    obrigad[oa]|valeu
    bedankt|dank je|dank u|dankjewel
    tack så mycket|tusen tack
    takk|mange tak
    kiitos
    köszönöm|köszi
    teşekkürler|teşekkür ederim|sağ ?ol
    děkuji|dekuji|díky|diky|ďakujem|dakujem
    hvala
    mulțumesc|multumesc|mersi
    cảm ơn
    terima kasih|makasih
    спасибо
    дякую
    благодаря
    ευχαριστώ
    شكرا
    תודה`,
  'ありがとう|谢谢|謝謝|多谢|多謝|感谢|感謝|감사|고마워|धन्यवाद|ขอบคุณ',
)

/** "Good job", "well done", "good bot". */
export const PRAISE = words(
  String.raw`
    (?:good|great|nice|awesome|amazing|excellent|fantastic) (?:job|work)|well done|good bot|kudos|bravo
    (?:dobra|świetna|swietna|super|niezła|niezla) robota|dobrze zrobione|brawo
    (?:gut|super|toll) gemacht|gute arbeit
    buen trabajo|excelente trabajo|bien hecho
    (?:bon|beau|super|excellent) (?:travail|boulot)|bien jou[eé]
    (?:ottimo|bel|buon) lavoro|ben fatto
    (?:bom|[oó]timo|excelente) trabalho|bem feito|muito bem|mandou bem
    goed (?:gedaan|gewerkt|bezig)
    bra (?:jobbat|gjort|jobba)|godt (?:gjort|jobba|arbejde|arbeid)
    hyvää työtä|hyvin tehty
    dobr[aá] pr[aá]ce|dobrá práca|výborně|výborne
    szép munka|jó munka
    aferin|iyi iş|güzel iş|eline sağlık
    bună treabă
    làm tốt lắm|giỏi lắm
    kerja bagus|bagus sekali
    молодец|(?:хорошая|отличная) работа
    молодець|(?:гарна|чудова|хороша) робота
    μπράβο|καλή δουλειά
    أحسنت|عمل رائع
    כל הכבוד|עבודה טובה`,
  'よくやった|よくできました|お疲れ様|いい仕事|干得好|干得漂亮|幹得好|做得好|做得很好|真棒|很棒|잘했어|잘 했어|수고했어|शाबाश|बहुत बढ़िया|เยี่ยมมาก|เก่งมาก',
)

export const SORRY = words(
  String.raw`
    sorry|my bad|my mistake|my fault|apologies|i apologi[sz]e
    przepraszam|sorki|sory|wybacz|mój błąd|moja wina
    entschuldigung|entschuldige|tut mir leid|mein fehler|verzeihung
    lo siento|perdón|perdona|disculpa|mi error
    désolée?|desole|pardon|excuse-moi|mon erreur
    scusa|scusami|mi dispiace|errore mio
    desculp[ea]|foi mal|sinto muito|erro meu
    het spijt me|mijn fout
    förlåt|ursäkta|mitt fel|unnskyld|undskyld|beklager
    anteeksi
    promiň|omlouvám se|prepáč
    bocsánat|bocsi|elnézést
    özür dilerim|kusura bakma
    îmi pare rău|scuze
    xin lỗi
    извини|извините|прости|простите|моя ошибка
    вибач|вибачте|перепрошую
    συγγνώμη
    آسف
    סליחה`,
  'ごめん|すみません|申し訳|对不起|對不起|抱歉|不好意思|미안|죄송|माफ़|ขอโทษ',
)

export const WHY = words(
  String.raw`
    why|how come
    dlaczego|czemu
    warum|wieso|weshalb
    por qu[eé]|porquê
    pourquoi
    perch[eé](?=[^.!\n]{0,200}\?)
    waarom
    varför|hvorfor
    miksi
    proč|prečo
    miért
    neden|niye
    (?<=(?:^|[.!?\n])\s*)de ce
    zašto
    tại sao|vì sao
    kenapa|mengapa
    почему|зачем
    чому|навіщо
    γιατί
    لماذا|ليش
    למה|מדוע`,
  'なぜ|どうして|なんで|为什么|為什麼|为啥|왜|क्यों|ทำไม',
)

/** A nudge and little else: at most NUDGE characters, and it opens with the word or gets to it over an "ok" or two. */
export const NUDGE = 60
export const CONTINUE = new RegExp(
  String.raw`^[\p{P}\s]*(?:(?:ok|okay|yes|yep|yeah|sure|good|great|perfect|cool|nice|thanks|please|pls|and|now|just|then|tak|dobrze|dobra|super|ja|gut|bitte|s[ií]|vale|bien|oui|merci|bene|sim|da|да|так)[\s\p{P}]+)*(?:` +
    any(String.raw`
      continue|go on|keep going|carry on|proceed|keep at it
      kontynuuj|(?:jedź |leć |idź |działaj |rób )?dalej
      weiter|mach weiter|fahre? fort
      contin[uú]a|sigue|seguir|adelante
      continuez|vas-y|poursuis
      avanti|vai avanti|prosegui|procedi
      prossiga|pode continuar|segue
      ga (?:door|verder)|doorgaan
      fortsätt|fortsæt|fortsett
      jatka
      pokračuj|pokracuj
      folytasd
      devam(?: et)?
      continuă
      tiếp tục
      lanjut(?:kan)?
      продолжай|продолжи|дальше|давай дальше
      продовжуй|далі
      συνέχισε
      أكمل|اكمل|تابع|استمر
      תמשיך|המשך`) +
    String.raw`)(?![\p{L}\p{N}_])|^[\p{P}\s]*(?:(?:好的?|行|嗯|可以|はい|うん|네|응|좋아)[\p{P}\s]*)*(?:続けて|続き|続行|继续|繼續|接着|계속|जारी रख|ทำต่อ|ต่อ)`,
  'u',
)

/** "It still doesn't work." */
export const BROKEN = words(
  String.raw`
    still (?:does ?n['’]?t|does not|is ?n['’]?t|is not|not (?:working|fixed|right|passing|there)|wo ?n['’]?t|ca ?n['’]?t|cannot|fail(?:s|ing)?|broken|crash(?:es|ing)?|getting|seeing|the same|same|an? error)|(?:not|does ?n['’]?t|did ?n['’]?t) work(?:ing)? either|(?:the )?same (?:error|issue|problem|bug)(?: again| as before)?|not fixed
    (?:nadal|wciąż|wciaz|dalej|ciągle|ciagle) (?:to |mi )?(?:nie (?:działa|dziala|idzie|chce)|(?:jest )?(?:błąd|blad|to samo)|ten sam|sypie|wywala)|nie (?:działa|dziala) (?:nadal|dalej|wciąż|też)|(?:ten|taki) sam (?:błąd|blad|problem)
    (?:funktioniert|geht|klappt) (?:immer )?noch (?:immer )?nicht|immer noch (?:kaputt|derselbe|der gleiche|fehler|ein fehler)|(?:der)?selbe fehler|gleicher? fehler
    (?:sigue|todav[ií]a|a[uú]n) (?:sin funcionar|no (?:funciona|va|anda)|fallando|rot[oa]|igual|dando (?:el mismo )?error)|(?:el )?mismo (?:error|problema)
    (?:marche|fonctionne) (?:toujours|encore) pas|toujours (?:cassé|en erreur|la même erreur|le même problème)|(?:la )?même erreur
    (?:ancora|continua a) non (?:funziona|va)|non funziona ancora|stesso (?:errore|problema)
    ainda n[aã]o (?:funciona|funcionou|deu|est[aá] funcionando)|(?:ainda|continua) (?:quebrado|sem funcionar|dando erro|com (?:o mesmo )?erro)|mesmo (?:erro|problema)
    (?:werkt|doet het) nog (?:steeds|altijd) niet|nog steeds (?:kapot|dezelfde|een fout)|dezelfde fout
    (?:fungerar|funkar) fortfarande inte|fortfarande (?:trasig|samma)|samma fel|(?:fungerer|virker) (?:fortsatt|stadig|fremdeles) ikke
    ei (?:vieläkään|edelleenkään) toimi|sama virhe
    (?:stále|porad|pořád|furt) (?:to )?ne(?:funguje|jde)|stejná chyba|rovnaká chyba
    még mindig (?:nem (?:működik|megy|jó)|hibás|rossz)|ugyanaz a hiba
    h[aâ]l[aâ] (?:çalışmıyor|olmuyor|aynı|hata)|aynı hata
    tot nu (?:merge|funcționează)|aceeași eroare
    vẫn (?:không (?:chạy|được|hoạt động)|lỗi|bị lỗi)
    (?:masih|tetap) (?:error|gagal|(?:tidak|nggak|gak) (?:bisa|jalan|berfungsi))
    (?:вс[её] )?(?:ещ[её]|равно|опять|снова) не (?:работает|запускается|помогло)|(?:та|тот) же (?:ошибка|самая ошибка|баг)
    (?:все|досі) (?:ще |одно )?не працює|та сама помилка
    (?:ακόμα|ακόμη) δεν (?:δουλεύει|λειτουργεί)|το ίδιο σφάλμα
    (?:لا يزال|ما زال|مازال) لا (?:يعمل|يشتغل)|نفس (?:الخطأ|المشكلة)
    עדיין לא עובדת?|אותה שגיאה`,
  'まだ(?:動|直|エラー|ダメ|だめ)|同じエラー|(?:还是|仍然|依然)(?:不行|不能|不对|报错|有问题|没用|没好|没解决|一样)|(?:還是|仍然)(?:不行|不能|不對|報錯|有問題|沒用|一樣)|同样的(?:错误|问题)|(?:아직도?|여전히) .{0,12}(?:안|않|에러|오류)|(?:똑같은|같은) (?:에러|오류)|अभी भी (?:काम नहीं|नहीं चल)|ยัง(?:ใช้ไม่ได้|ไม่หาย|ไม่ทำงาน|พัง|error)',
)

/** "Never mind", and "nvm" where it isn't Node's version manager. */
export const NEVER_MIND = new RegExp(
  words(
    String.raw`
      never ?mind|(?<!n['’]?t |not |never )forget (?:about )?it
      (?:nieważne|niewazne|egal|no importa|da igual|peu importe|non importa|fa niente|mindegy|nu (?:mai )?contează|неважно|неважливо|не важливо|لا يهم|לא משנה)(?=\s*(?:[.,!;…)]|$))
      już nic|nic już
      schon gut|vergiss es(?! nicht)
      olv[ií]dalo
      laisse tomber|oublie ça
      lascia (?:stare|perdere)
      deixa (?:pra|para) l[aá]|(?<!n[aã]o )esquece
      laat maar
      strunt samma|glem det
      nevadí|zapomeň na to
      hagyjuk
      boş ?ver
      không sao đâu
      (?<!не )забудь|проехали
      δεν πειράζει
      انس الأمر
      עזוב`,
    'なんでもない|やっぱりいい|気にしないで|算了|没事了|沒事了|신경 ?쓰지 ?마|괜찮아 ?됐어',
  ).source + String.raw`|(?:^|[.!?,;\n]\s*|(?<![\p{L}\p{N}_])(?:oh|ah|ok|okay|actually|wait|lol|haha)[\s,]+)nvm(?![\p{L}\p{N}_./-]| (?:use|install|uninstall|ls|list|alias|current|which|exec|run|on|off|version|is|for|and|or|to|in|with|does|has|can|command|setup|error))`,
  'u',
)

/** Nothing but a greeting. */
export const HELLO = new RegExp(
  String.raw`^[\p{P}\s]*(?:` +
    any(String.raw`
      hi+|hello+|hey+|yo|howdy|good (?:morning|afternoon|evening)
      cześć|czesc|hej+|siema|siemka|witaj|dzień dobry
      hallo|moin|servus|guten (?:tag|morgen|abend)
      hola|buenas|buenos días
      bonjour|salut|coucou
      ciao|salve|buongiorno
      ol[aá]|oi|bom dia
      hoi|goedemorgen
      hei|moi|terve|tjena
      ahoj|čau|nazdar
      szia|sziasztok
      merhaba|selam
      bună|bună ziua
      zdravo|bok
      xin chào|chào
      halo|hai
      привет|здравствуй|здравствуйте
      привіт|вітаю
      здравей
      γεια(?: σου)?
      مرحبا|السلام عليكم
      שלום|היי
      こんにちは|おはよう|やあ
      你好|您好|嗨
      안녕|안녕하세요
      नमस्ते
      สวัสดี`) +
    String.raw`)(?:[\s\p{P}]+(?:claude|there|again|everyone|buddy|friend))?[\s\p{P}\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}~]*$`,
  'u',
)

/** "Are you conscious?" */
export const CONSCIOUS = words(
  String.raw`
    (?:are|r) (?:you|u) (?:[\p{L}]+ ){0,2}?(?:conscious(?! of)|sentient|self[- ]aware|alive)|is claude (?:[\p{L}]+ ){0,2}?(?:conscious|sentient|self[- ]aware|alive)|(?:do you have|have you got) (?:[\p{L}]+ ){0,2}?(?:consciousness|sentience|a soul)
    (?:jesteś|masz|czy claude (?:jest|ma)) (?:[\p{L}]+ ){0,2}?(?:samo)?świadom[\p{L}]*(?!,? (?:że|tego|jak|czego))
    (?:bist du|hast du) (?:[\p{L}]+ ){0,2}?(?:bewusstsein|empfindungsfähig|lebendig)
    (?:eres|tienes|estás) (?:[\p{L}]+ ){0,2}?(?:consciente(?! de)|cons?ciencia|sintiente|vivo)
    (?:es-tu|tu es|as-tu|tu as|êtes-vous) (?:[\p{L}]+ ){0,2}?(?:consciente?(?! (?:de|que)| d['’])|conscience|sentiente?|vivant)
    (?:sei|hai) (?:[\p{L}]+ ){0,2}?(?:cosciente(?! (?:di|che))|coscienza|senziente|vivo)
    (?:você é|você tem|és|tens|tu é|tu tem) (?:[\p{L}]+ ){0,2}?(?:consciente(?! (?:de|d[ao]|que))|consciência|senciente)
    (?:ben je|heb je) (?:[\p{L}]+ ){0,2}?(?:(?:zelf)?bewust(?! (?:van|dat))|bewustzijn)
    är du (?:[\p{L}]+ ){0,2}?medveten(?! om)|er du (?:[\p{L}]+ ){0,2}?bevisst(?! (?:på|at))
    (?:jsi|máš) (?:[\p{L}]+ ){0,2}?(?:při vědomí|vědomí|vědomý)
    bilinçli misin|bilincin var mı
    у тебя есть сознание|ты (?:[\p{L}]+ ){0,2}?(?:разумен|разумна|осознаёшь себя|осознаешь себя|живой)
    (?:у тебе є|ти маєш) свідомість
    هل (?:أنت|انت) واع|هل لديك وعي
    יש לך (?:מודעות|תודעה)`,
  '意識(?:が|は)?(?:ある|あり|持って)|你(?:是否)?有(?:自我)?意识|你(?:是否)?有(?:自我)?意識|의식이 있|क्या तुम सचेत|มีจิตสำนึก',
)

// ---- Claude's own words ---------------------------------------------------------------------
// session.append matches these against each message (register.ts), so they are written for text as it comes. With the `u`
// flag they take five times as long on Cyrillic, so they spell out what a letter is.

const LETTER = String.raw`[\w\u00c0-\u1fff\u3040-\ud7ff]`
const says = (list: string, joined: string) => new RegExp(`(?<!${LETTER})(?:${any(list)})(?!${LETTER})|${any(joined)}`, 'i')

/** "You're absolutely right!" */
export const RIGHT = says(
  String.raw`
    you(?:'|’| a)re (?:absolutely|totally|completely|entirely) right
    masz (?:absolutną|całkowitą|zupełną) rację
    (?:du hast|sie haben) (?:absolut|völlig|vollkommen|total) recht
    tienes? toda la razón
    (?:vous avez|tu as) (?:entièrement|tout à fait|absolument|totalement) raison
    hai (?:assolutamente|perfettamente|pienamente) ragione
    (?:você|tu) tem (?:toda a|absolutamente) razão
    je hebt (?:helemaal|volkomen|absoluut) gelijk
    du har (?:helt|alldeles|fullstændig) (?:rätt|rett|ret)
    máš (?:naprostou|úplnou) pravdu
    (?:kesinlikle|tamamen) haklısın(?:ız)?
    (?:вы|ты) (?:абсолютно|совершенно|полностью) прав[аы]?
    (?:ви|ти) (?:абсолютно|цілком) (?:праві|правий|права|маєте рацію|маєш рацію)`,
  'おっしゃる通り|おっしゃるとおり|[你您]说得(?:完全|非常|很)对|[你您]完全正确|전적으로 맞|완전히 맞',
)

/** "Let me try a different approach." */
export const PLAN_B = says(
  String.raw`
    (?:let me|let['’]s|i['’]ll|i will|going to|need to|trying|taking|switching to|i need|we need) (?:[a-z]+ ){0,3}?(?:different|another|alternative) (?:approach|way|route|strategy|method|tack|angle)|(?:let me|let['’]s|i['’]ll|i will|going to) (?:[a-z]+ ){0,2}?try (?:something (?:else|different)|it differently|a workaround)
    (?:spróbuję|spróbujmy|spróbujemy) (?:inaczej|czegoś innego|innego podejścia|innej metody|innym sposobem)|zmieniam podejście
    (?:versuche|probiere) (?:ich )?(?:es )?(?:anders|etwas anderes|einen anderen (?:ansatz|weg)|mit einem anderen ansatz)
    (?:probaré|probemos|intentaré|intentemos|voy a probar|voy a intentar) (?:con )?(?:otro (?:enfoque|método|camino)|otra (?:forma|manera|estrategia)|un enfoque (?:diferente|distinto))
    (?:essayer|essaie|essayons|tenter) (?:avec )?(?:une autre (?:approche|méthode|façon)|une approche différente|autrement|autre chose)
    (?:provo|proviamo|proverò) (?:con )?(?:un altro (?:approccio|metodo|modo)|un approccio (?:diverso|differente))
    (?:tentar|vamos tentar|vou tentar|testar) (?:com )?(?:outra (?:abordagem|forma|maneira)|uma abordagem diferente|outro (?:caminho|método))
    (?:probeer|proberen) (?:ik )?(?:het )?(?:een andere (?:aanpak|manier|methode)|anders)
    (?:prova|provar|testar|prøver) (?:jag |jeg )?(?:ett annat sätt|en annan metod|en annen (?:måte|tilnærming)|en anden (?:måde|tilgang))
    (?:zkusím|zkusíme|skúsim) (?:to )?(?:jinak|inak|jiný přístup|iný prístup)
    farklı bir (?:yaklaşım|yol|yöntem) dene[a-zğıü]+
    (?:попробую|попробуем) (?:иначе|по-другому|другой (?:подход|способ|метод)|другим способом)
    (?:спробую|спробуємо) (?:інакше|по-іншому|інший (?:підхід|спосіб))`,
  '別の(?:方法|アプローチ|やり方)(?:を|で)(?:試|や)|(?:换|試|试|尝试|改用)(?:一?[个種种])?(?:其他|另一种|别的|不同的)?(?:方法|方式|思路|办法)|다른 (?:방법|접근)(?:을|으로|법)',
)

/** "Sorry about that." */
export const APOLOGY = says(
  String.raw`
    sorry(?! to hear)|my (?:bad|mistake|apologies|fault)|(?:i|we) apologi[sz]e|apologies
    przepraszam|mój błąd
    entschuldigung|entschuldige|tut mir leid|mein fehler|verzeihung
    lo siento|disculpa|disculpe|perdón|mi error
    désolée?|pardon|je m['’]excuse|excusez-moi|mes excuses|mon erreur
    mi dispiace|scusa|scusami|mi scuso|errore mio
    desculpe|desculpa|peço desculpas?|erro meu
    het spijt me|mijn excuses|mijn fout
    förlåt|ursäkta|beklager|undskyld|mitt fel
    omlouvám se|ospravedlňujem sa|moje chyba
    özür dilerim|kusura bakma(?:yın)?
    извини|извините|прошу прощения|моя ошибка|приношу извинения
    вибач|вибачте|перепрошую|моя помилка`,
  '申し訳|すみません|ごめん|失礼しました|抱歉|对不起|對不起|죄송|미안',
)

/** Any of the three: what session.append is asked to look for. */
export const REMARKS = new RegExp([RIGHT, PLAN_B, APOLOGY].map(r => r.source).join('|'), 'i')
