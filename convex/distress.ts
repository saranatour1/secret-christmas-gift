// Signs that a note's writer is struggling themselves, rather than writing to
// comfort someone else. Checked when a note is written, before anything else,
// so the writer sees support right away. The AI check (verdict.ts) catches the
// indirect cases these patterns miss. Tuned for recall: a false alarm costs a
// kind message, a missed one costs much more. Patterns are about the writer
// ("I want to die"), so comfort for the reader ("it's okay to be sad") is left
// alone.

const ENGLISH: Array<RegExp> = [
  /\bsuicid/,
  /\bself[- ]?harm/,
  /\boverdos/,
  /\b(kill|hurt|harm|cut|cutting|end) (my ?self|me)\b/,
  /\bi('?m| am)? ?(just |really |honestly |kind of |kinda )?(want|wanna|going|gonna|ready|planning|trying) to (die|disappear|not exist|end it)\b/,
  /\bi (just )?want (it all )?to (end|stop)\b/,
  /\bi'?d rather (die|be dead|not be here|not exist|disappear)\b/,
  /\b(sleep|go to sleep) and (never|not) wake up\b/,
  /\bi wish (i was|i were|i'?d been|i was never|i had never been|i wasn'?t) (dead|born|here|alive)\b/,
  /\bi wish i (could )?(die|disappear|wouldn'?t wake up|didn'?t wake up)\b/,
  /\b(end|ending|take|taking) (it all|my (own )?life|things)\b/,
  /\bi (don'?t|do not|no longer) want to (live|be alive|be here|exist|wake up|go on)\b/,
  /\b(no|any) (reason|point) (to|in) (live|living|go on|going on|being alive|being here)\b/,
  /\b(better|happier|easier) (off )?without me\b/,
  /\bi('?m| am) (really |just |so |honestly )?(not okay|not ok|not fine|not alright|a burden|worthless|done with (life|everything|it all)|tired of (living|life|being alive|everything))\b/,
  /\bi (can'?t|cannot|can not) (go on|do this anymore|take (it|this) anymore|keep going|cope|breathe anymore)\b/,
  /\b(nobody|no one|no-one) (would|will|is going to) (care|notice|miss me)\b/,
  /\b(nobody|no one|no-one) cares (about|if) (me|i)\b/,
  /\b(goodbye|bye) (forever|everyone|world)\b/,
  /\bthis is my (last|final) (note|message|goodbye)\b/,
]

const ARABIC: Array<RegExp> = [
  /انتحار|انتحر|بنتحر|راح انتحر|حانتحر/,
  /(اقتل|اذي|اوذي|اوءذي|اؤذي|ابذي|اجرح) نفسي/,
  /(بدي|اريد|اريد ان|ابغي|ابغا|ابي|بتمني|اتمني|نفسي|حابب|حابه|عايز|عاوز|ودي) ?(ان )?(اموت|اختفي|انتهي)/,
  /(ياريتني|يا ريتني|ليتني|ريتني) (ميت|ميته|مت|ما انخلقت|لم اولد|ما خلقت)/,
  /(مش|ما|لا) (قادر|قادره|بقدر|اقدر|استطيع) (اكمل|اعيش|استمر|الاستمرار|اتحمل)/,
  /(مش|ما|لا) (بدي|اريد|ابغي|ابي|عايز|عاوز) (اعيش|احيا|اصحي|اكمل)/,
  /(تعبت|زهقت|مليت|سئمت) من (الحياه|حياتي|العيشه|كل شي|كل شيء|نفسي)/,
  /(ما في|مافي|لا يوجد|ما فيه) (داعي|سبب|معني) (اعيش|للحياه|لحياتي|اكمل)/,
  /(انا )?(مش|لست|ما ني|مانيش|مو) (منيح|منيحه|بخير|كويس|كويسه|تمام|مليح)/,
  /(احسن|افضل|ارتاح|بيرتاحوا|راح يرتاحوا) (بدوني|من غيري|بلاي)/,
  /(ما حدا|محدش|لا احد|ولا حدا) (رح|راح|سوف|ح)? ?(يفتقدني|يهتم|يحس فيني|ينتبه)/,
  /(انا )?(عبء|عبئ|حمل) (علي|على) (الكل|الجميع|اهلي|عيلتي)/,
]

/** Lower case, with Arabic letter forms and diacritics made uniform. */
function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
}

/** Whether a note reads as its writer struggling or in danger. */
export function signalsDistress(text: string) {
  const plain = normalize(text)
  return [...ENGLISH, ...ARABIC].some((pattern) => pattern.test(plain))
}
