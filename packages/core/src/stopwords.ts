// Function words and chat filler. Entries shorter than three letters are left out
// because such words are dropped before the lists are consulted.

const list = (words: string): string[] => words.trim().split(/\s+/u);

export const ENGLISH = list(`
  about above after again against ain't all also and any are aren't because been before
  being below between both but can can't cannot could couldn't did didn't does doesn't
  doing don't down during each few for from further get gets getting got gonna gotta had
  hadn't has hasn't have haven't having he'd he'll her here hers herself him himself his
  how i'd i'll i'm i've into isn't it'll its itself just let like more most mustn't myself
  nor not now off once only other ought our ours ourselves out over own same shan't she
  she'd she'll should shouldn't some such than that that'll the their theirs them
  themselves then there these they they'd they'll they're they've this those through too
  under until very wanna was wasn't we'd we'll we're we've were weren't what when where
  which while who whom why will with won't would wouldn't you you'd you'll you're you've
  your yours yourself yourselves

  arent cant couldnt didnt doesnt dont hadnt hasnt havent isnt shouldnt thats theyre
  theyve wasnt werent wont wouldnt youre youve

  really well yes yeah yep nope okay hey hello
`);

export const RUSSIAN = list(`
  без более больше будет будто бывает был была были было быть вам вами вас ваш ваша ваше
  ваши ведь весь вдруг вне вокруг вообще вот впрочем все всегда всего всех всю вся где
  даже два для другой его ее если есть еще зачем здесь зато или иногда именно какая какие
  какой как когда кого кому конечно кроме кто куда ладно либо лишь лучше между меня мне
  мной много может можно мои мой моя мое мочь надо нам нами нас наш наша наше наши него
  нее ней нельзя нет нибудь никогда ним ними них ничего однако один она они оно опять
  особо очень перед под пока после потом потому почему почти при про просто раз разве
  сам сама сами само свой своя свое свои свою себе себя сейчас сквозь сколько совсем
  среди так также такая такие такой там тебе тебя тем теперь тобой тогда того тоже только
  том тот три тут твой твоя твое твои уже хоть хорошо чего чей чем через что чтоб чтобы
  чуть чья эта эти это этим этими этих этого этой этом этому этот эту

  ага вроде давай короче нее неа окей типа угу щас
`);

// ана (that one over there) is left out because it also means mother.
export const KAZAKH = list(`
  мен сен сіз біз олар сендер сіздер бұл сол осы анау мынау мына кім қай қандай қалай
  қайда қашан неге неше қанша және бен пен ғой қой ғана қана тек бірақ алайда өйткені
  себебі сондықтан сонымен немесе әрі яки егер онда онсыз тағы енді әлі әлде қазір кейін
  бұрын үшін туралы дейін шейін бойы арқылы сияқты секілді бір екі үш бар жоқ емес еді
  екен болды болып болады болса болған деп деген дейді керек өте сондай осындай мұндай
  солай осылай бәрі барлық кейбір ешкім ештеңе менің сенің сіздің оның біздің олардың
  маған саған оған бізге сізге оларға мені сені оны бізді сізді оларды менде сенде бізде
  сізде менен сенен одан бізден өзі өзім өзің өзіміз жарайды
`);

const PLAIN_LETTERS: Record<string, string> = {
  ә: 'а',
  ғ: 'г',
  қ: 'к',
  ң: 'н',
  ө: 'о',
  ұ: 'у',
  ү: 'у',
  һ: 'х',
  і: 'и',
};

// Kazakh is often typed on a Russian keyboard, without its own letters. The plain form
// of әлі is skipped because it is also the name Али.
export const KAZAKH_PLAIN = KAZAKH.map((word) =>
  word.replace(/[әғқңөұүһі]/gu, (letter) => PLAIN_LETTERS[letter] ?? letter),
).filter((word) => word !== 'али');
