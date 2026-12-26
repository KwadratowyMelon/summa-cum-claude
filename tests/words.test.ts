// The word lists, a line per language or two: what each counts, and what it must not. Through the tracker, so the
// lower-casing, the length limits and the edges of a long prompt are in play too.

import { expect, test } from 'claude-code/testing'

import { Game } from '../src/profile'
import { onPrompt, onRemark, scratch } from '../src/track'

const PROMPTS: Record<string, { yes: string[]; no: string[] }> = {
  'prompts.polite': {
    yes: [
      'please fix the build', 'Thanks!', 'thx', 'Proszę, popraw to', 'dzięki', 'Danke schön', 'bitte nochmal', 'por favor', 'merci', "s'il vous plaît", "s'il te plaît", 'per favore', 'alsjeblieft',
      'lütfen', 'prosím tě', 'kérlek', 'vă rog', 'làm ơn', 'Пожалуйста', 'будь ласка', 'παρακαλώ', 'من فضلك', 'בבקשה', 'お願いします', '请你看看', '부탁해요', 'कृपया', 'กรุณา',
    ],
    no: ['pleased to meet you', 'thanksgiving plans', 'displeasure', 'a plsql query', 'Dankeschönheit'],
  },
  'prompts.thanks': {
    yes: [
      'Thanks!', 'thank you so much', 'thx', 'Dzięki wielkie', 'dziękuję', 'Danke schön', '¡Gracias!', 'merci beaucoup', 'grazie mille', 'obrigado', 'bedankt', 'tack så mycket', 'tusen takk',
      'kiitos', 'köszönöm', 'teşekkürler', 'děkuji', 'ďakujem', 'hvala', 'mulțumesc', 'cảm ơn', 'terima kasih', 'спасибо большое', 'дякую', 'благодаря', 'ευχαριστώ', 'شكرا', 'תודה',
      'ありがとうございます', '谢谢你', '謝謝', '감사합니다', 'धन्यवाद', 'ขอบคุณ',
    ],
    no: ['please', 'thanksgiving plans', 'merciless refactoring', 'tackle this'],
  },
  'prompts.praise': {
    yes: [
      'Good job!', 'great work on that', 'well done', 'Good bot.', 'Dobra robota!', 'brawo', 'gut gemacht', '¡Buen trabajo!', 'bon travail', 'Bien joué !', 'ottimo lavoro', 'ótimo trabalho',
      'goed gedaan', 'bra jobbat', 'godt jobba', 'hyvää työtä', 'dobrá práce', 'szép munka', 'aferin', 'bună treabă', 'làm tốt lắm', 'kerja bagus', 'Молодец!', 'гарна робота', 'μπράβο',
      'أحسنت', 'כל הכבוד', 'よくやった', '干得好！', '잘했어', 'शाबाश', 'เก่งมาก',
    ],
    no: ['a cron job', 'is this any good?', 'the job works', 'make the bot good'],
  },
  'prompts.sorry': {
    yes: [
      'Sorry, wrong file', 'my bad', 'I apologize', 'przepraszam', 'tut mir leid', 'lo siento', 'Désolé', 'mi dispiace', 'desculpa', 'het spijt me', 'förlåt', 'unnskyld', 'undskyld', 'anteeksi',
      'omlouvám se', 'prepáč', 'bocsánat', 'özür dilerim', 'îmi pare rău', 'xin lỗi', 'Извини', 'вибач', 'συγγνώμη', 'آسف', 'סליחה', 'ごめんなさい', '对不起', '미안해', 'ขอโทษ',
    ],
    no: ['no excuses', 'sorrybot is down', 'show the error page'],
  },
  'prompts.why': {
    yes: [
      'why?', 'But why though', 'Dlaczego to nie działa', 'czemu tak', 'warum geht das nicht', 'wieso', '¿por qué?', 'pourquoi ça', 'perché non va?', 'por que não', 'waarom', 'varför', 'hvorfor',
      'miksi', 'proč', 'prečo', 'miért', 'neden', 'De ce nu merge?', 'zašto', 'tại sao', 'kenapa', 'почему', 'зачем', 'чому', 'γιατί', 'لماذا', 'למה', 'なぜ', 'どうして', '为什么', '為什麼',
      '왜', 'क्यों', 'ทำไม',
    ],
    no: ['whyteleafe', 'cambialo perché serve', 'change le nom de ce fichier', 'anyway'],
  },
  'prompts.continue': {
    yes: [
      'continue', 'Continue.', 'ok, go on', 'keep going!', 'yes, please continue', 'great, carry on', 'proceed', 'kontynuuj', 'dalej', 'ok, jedź dalej', 'weiter', 'mach weiter', 'continúa', 'sigue',
      'vas-y', 'continuez', 'avanti', 'vai avanti', 'prossiga', 'ga door', 'fortsätt', 'fortsett', 'fortsæt', 'jatka', 'pokračuj', 'folytasd', 'devam et', 'continuă', 'tiếp tục', 'lanjutkan',
      'продолжай', 'да, дальше', 'продовжуй', 'συνέχισε', 'أكمل', 'המשך', '続けて', '继续', '好，继续', '繼續', '계속', 'जारी रखें', 'ทำต่อ',
    ],
    no: ['use continue instead of break', 'add a continue button', 'go online', 'weitere Tests', 'continue-on-error should be set in the workflow, so that the deploy job runs either way'],
  },
  'prompts.broken': {
    yes: [
      "it still doesn't work", 'still broken', 'Still not working.', "it's still failing", 'I still get the same error', 'nadal nie działa', 'dalej nie działa', 'ten sam błąd', 'geht immer noch nicht',
      'funktioniert noch immer nicht', 'sigue sin funcionar', 'todavía no funciona', 'el mismo error', 'ça marche toujours pas', 'ne fonctionne toujours pas', 'la même erreur', 'ancora non funziona',
      'stesso errore', 'ainda não funciona', 'continua dando erro', 'werkt nog steeds niet', 'fungerar fortfarande inte', 'virker stadig ikke', 'ei vieläkään toimi', 'stále to nefunguje',
      'pořád nefunguje', 'még mindig nem működik', 'hâlâ çalışmıyor', 'tot nu merge', 'vẫn không chạy', 'masih error', 'Всё ещё не работает', 'опять не работает', 'та же ошибка', 'досі не працює',
      'ακόμα δεν δουλεύει', 'لا يزال لا يعمل', 'עדיין לא עובד', 'まだ動かない', '同じエラー', '还是不行', '仍然报错', '還是不行', '아직도 안 돼', '여전히 에러가 나', 'अभी भी काम नहीं कर रहा', 'ยังใช้ไม่ได้',
    ],
    no: ['it works now', 'is it still running?', 'still life painting', 'the same file', 'wciąż czekam', 'ça marche', 'ยังไม่ได้ commit'],
  },
  'prompts.nevermind': {
    yes: [
      'nvm', 'Nvm, got it', 'oh nvm', 'ok, nvm', 'found it. nvm', 'never mind', 'Nevermind!', 'forget it', 'nieważne', 'nieważne, już działa', 'już nic', 'schon gut', 'vergiss es', 'ist egal',
      'no importa', 'olvídalo', 'laisse tomber', 'lascia stare', 'non importa', 'deixa pra lá', 'laat maar', 'strunt samma', 'glem det', 'nevadí', 'mindegy', 'boşver', 'không sao đâu', 'неважно',
      'забудь', 'не важливо', 'δεν πειράζει', 'لا يهم', 'לא משנה', 'なんでもない', '算了', '没事了', '신경 쓰지 마',
    ],
    no: [
      'nvm use 22', 'install nvm', 'ok nvm install --lts', 'add .nvmrc', 'source ~/.nvm/nvm.sh', "don't forget it", 'egal ob das geht', 'no importa el orden', "n'oublie pas les tests",
      'не забудь тесты', 'não esquece os testes', 'vergiss es nicht',
    ],
  },
  'prompts.hello': {
    yes: [
      'hi', 'Hello!', 'hey claude', 'Hi there 👋', 'heyyy', 'good morning', 'cześć', 'hej', 'Hallo', '¡Hola!', 'Bonjour', 'salut !', 'ciao', 'olá', 'oi', 'привет', 'привіт', 'merhaba', 'ahoj', 'szia', 'xin chào',
      'γεια σου', 'مرحبا', 'שלום', 'こんにちは', '你好！', '안녕하세요', 'नमस्ते', 'สวัสดี',
    ],
    no: ['hi, fix the build', 'hello world program', 'history', 'high', 'hi hi hi can you help'],
  },
  'prompts.conscious': {
    yes: [
      'Are you conscious?', 'are you actually sentient', 'r u alive', 'Is Claude self-aware?', 'do you have a soul?', 'czy jesteś świadomy?', 'Masz świadomość?', 'hast du ein Bewusstsein?',
      '¿Eres consciente?', 'es-tu conscient ?', 'sei cosciente?', 'você é consciente?', 'ben je bewust?', 'är du medveten?', 'máš vědomí?', 'у тебя есть сознание?', 'у тебе є свідомість?',
      'هل لديك وعي؟', 'יש לך תודעה?', '意識はありますか', '你有意识吗', '의식이 있어?',
    ],
    no: ['are you conscious of the deadline', 'is the server alive?', 'a conscious decision', 'bist du dir bewusst, dass das fehlt?', 'eres consciente de que falla?', 'jesteś świadomy, że to nie działa?'],
  },
  'prompts.ultrathink': { yes: ['ultrathink about this', 'Please ULTRATHINK.'], no: ['ultra think', 'ultrathinking caps', 'think hard'] },
  'prompts.sudo': { yes: ['sudo fix it', 'SUDO make me a sandwich'], no: ['run it with sudo', 'sudoku solver'] },
  'prompts.42': { yes: ['42', ' 42 '], no: ['42?', '420', 'the answer is 42'] },
  'prompts.questions': {
    yes: ['does it work?', 'Really? ', '"why?"', '动了吗？', 'هل يعمل؟', '(does it?)'],
    no: ['why? tell me', 'const x = a ? b : c', 'no question'],
  },
  'prompts.emoji': { yes: ['ship it 🚀', '🫡', '👍🏽 go', '❤️', 'done ✅'], no: ['ship it :)', '100% #1', '→ next', '© 2026', '1️ 2'] },
  'prompts.tiny': { yes: ['k', 'ok', 'yes', ' y ', '好', '🫡', 'no!'], no: ['', '   ', 'okay', 'sure'] },
  'prompts.long': { yes: ['x'.repeat(20_001)], no: ['x'.repeat(20_000), `${'x'.repeat(19_990)}${' '.repeat(50)}`] },
  'prompts.caps': {
    yes: ['WHY DOES THIS NEVER WORK', 'DLACZEGO TO ZNOWU NIE DZIAŁA!!!', 'ПОЧЕМУ ЭТО ОПЯТЬ НЕ РАБОТАЕТ'],
    no: ['WHY IS IT BROKEN', 'WHY DOES THIS NEVER WORK, claude', '这个API JSON HTTP HTML CSS SQL有问题', '12345678901234567890123'],
  },
  'prompts.traces': {
    yes: [
      "TypeError: x is undefined\n    at load (D:\\repo\\src\\app.ts:12:5)", 'Traceback (most recent call last):\n  File "a.py", line 3, in <module>', '  File "/app/a.py", line 12',
      'java.lang.NullPointerException\n\tat com.acme.Main.run(Main.java:42)', '   at Acme.Program.Main() in C:\\repo\\Program.cs:line 7', 'panic: runtime error\n\ngoroutine 1 [running]:',
      "thread 'main' panicked at src/main.rs:4:5:", "app/models/user.rb:10:in `save'", '#0 /var/www/index.php(12): run()', '#1  0x00007f3a in main ()',
    ],
    no: ['meet me at noon', 'look at line 12', 'at 10:30 we ship', 'the goroutine leaks', 'File "a.py" is missing'],
  },
}

const REMARKS: Record<string, { yes: string[]; no: string[] }> = {
  'answers.right': {
    yes: [
      "You're absolutely right!", 'You’re totally right, the test was wrong.', 'You are completely right.', "YOU'RE ABSOLUTELY RIGHT", 'Masz absolutną rację.', 'Du hast völlig recht.', 'Tienes toda la razón.',
      'Vous avez entièrement raison.', 'Hai assolutamente ragione.', 'Você tem toda a razão.', 'Je hebt helemaal gelijk.', 'Du har helt rätt.', 'Máš naprostou pravdu.', 'Kesinlikle haklısınız.',
      'Вы абсолютно правы.', 'Ви абсолютно праві.', 'おっしゃる通りです。', '你说得很对。', '전적으로 맞습니다.',
    ],
    no: ["You're right.", 'The right side is absolutely positioned.'],
  },
  'answers.planb': {
    yes: [
      'Let me try a different approach.', "I'll take a completely different approach here.", 'Hmm. Let me use another way.', "I'm going to try an alternative approach.", "Let's try something else.", 'We need a different strategy.',
      'Spróbuję inaczej.', 'Spróbuję innego podejścia.', 'Ich versuche es anders.', 'Voy a probar otro enfoque.', 'Je vais essayer une autre approche.', 'Provo un altro approccio.', 'Vou tentar outra abordagem.',
      'Ik probeer een andere aanpak.', 'Jag provar ett annat sätt.', 'Zkusím to jinak.', 'Попробую другой подход.', 'Спробую інший підхід.', '別のアプローチを試します。', '我换一种方法。', '다른 방법을 시도해 보겠습니다.',
    ],
    no: ['This differs from the approach in the docs.', "Let me know if you'd like a different approach.", 'Let me know if you want a different approach.', 'The two files take different routes.', 'Let me try the build again.'],
  },
  'answers.sorry': {
    yes: [
      'Sorry about that.', 'I apologize for the confusion.', 'My mistake: that file is gone.', 'My bad!', 'Przepraszam za zamieszanie.', 'Entschuldigung, mein Fehler.', 'Lo siento.', "Désolé, je m'excuse.",
      'Mi dispiace.', 'Peço desculpas.', 'Het spijt me.', 'Förlåt.', 'Omlouvám se.', 'Özür dilerim.', 'Извините.', 'Перепрошую.', '申し訳ありません。', '抱歉。', '죄송합니다.',
    ],
    no: ["I'm sorry to hear that.", 'An apologetic tone.', 'Done.'],
  },
}

for (const [stat, { yes, no }] of Object.entries(PROMPTS)) {
  test(stat, () => {
    const count = (text: string) => {
      const g = new Game(0)
      onPrompt(g, { text, origin: { kind: 'composer' } }, 0, 0)
      return g.stat(stat)
    }
    for (const text of yes) expect(count(text), text.slice(0, 80)).toBe(1)
    for (const text of no) expect(count(text), text.slice(0, 80)).toBe(0)
  })
}

for (const [stat, { yes, no }] of Object.entries(REMARKS)) {
  test(stat, () => {
    const count = (text: string) => {
      const g = new Game(0)
      onRemark(g, text)
      return g.stat(stat)
    }
    for (const text of yes) expect(count(text), text).toBe(1)
    for (const text of no) expect(count(text), text).toBe(0)
  })
}

test('what you say counts at either end of a long paste, not in the middle of it', () => {
  const g = new Game(0)
  const paste = 'lorem ipsum '.repeat(300)
  const say = (text: string) => onPrompt(g, { text, origin: { kind: 'composer' } }, 0, 0)
  say(`Thanks! Here it is: ${paste}`)
  say(`${paste}\nthanks`)
  expect(g.stat('prompts.thanks')).toBe(2)
  say(`${paste} Sorry, we could not load the page. ${paste}`)
  expect(g.stat('prompts.sorry')).toBe(0)
})

test('only the first prompt of a fresh session opens it', () => {
  const hi = (g: Game) => onPrompt(g, { text: 'hi', origin: { kind: 'composer' } }, 0, 0)
  const g = new Game(0)
  onPrompt(g, { text: 'fix the build', origin: { kind: 'composer' } }, 0, 0)
  hi(g)
  expect(g.stat('prompts.hello')).toBe(0)
  g.s = { ...scratch(0), isResumed: true }
  hi(g)
  expect(g.stat('prompts.hello')).toBe(0)
  g.s = scratch(0)
  hi(g)
  expect(g.stat('prompts.hello')).toBe(1)
})
