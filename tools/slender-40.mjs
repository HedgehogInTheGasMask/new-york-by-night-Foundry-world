// Slender Man for the "Other" folder: a deliberately overpowered entity whose
// powers are named after the disciplines from the Дисциплины compendium.
export const SLENDER = {
  name: 'Слендермен',
  concept: 'Тот, кто стоит среди деревьев',
  nature: 'Хищник', demeanor: 'Безмолвный',
  appearance: 'Высокий, неестественно худой мужчина в чёрном костюме. Лицо — белая пустая овальная маска без глаз, носа и рта. За спиной шевелятся тонкие чёрные щупальца.',
  background: 'Он не живёт в городе — он живёт в промежутках между деревьями, в тумане на краю фотографий и в памяти тех, кто выжил после встречи с ним. Полиция Нью-Йорка списывает его жертвы на несчастные случаи, Камарилья делает вид, что его не существует, а Шабаш обходит леса стороной. Он не спешит: у него в запасе вечность и весь лес.',
  gear: 'Ничего. Ему не нужно оружие.',
  money: [0, 0],
  attrs: { strength: 7, dexterity: 6, stamina: 7, charisma: 5, manipulation: 8, appearance: 1, composure: 8, perception: 8, intelligence: 7, wits: 8, resolve: 9 },
  skills: {
    alertness: 6, athletics: 5, awareness: 4, brawl: 6, dodge: 4, empathy: 3, expression: 2, intimidation: 8,
    leadership: 5, persuasion: 4, streetwise: 3, subterfuge: 7, stealth: 7, survival: 6, investigation: 6,
    academics: 5, enigmas: 6, esoterica: 5, occult: 7, law: 2, linguistics: 4, medicine: 3, science: 3,
    technology: 2, drive: 2, firearms: 1, melee: 5, craft: 3, meditation: 5, research: 5, politics: 2,
    computer: 1, cosmology: 4, rituals: 4,
  },
  disciplines: [
    {
      name: 'Мощь', level: 8,
      powers: [
        { name: 'Хватка тени', level: 3, dice1: 'strength', dice2: 'brawl', desc: 'Щупальце обвивает жертву и поднимает её над землёй; вырваться можно только чистой силой.' },
        { name: 'Сокрушение', level: 6, dice1: 'strength', dice2: 'intimidation', desc: 'Один удар ломает кости и двери. Урон летальный, сопротивление возможно только Стойкостью.' },
        { name: 'Разрыв', level: 8, dice1: 'strength', dice2: 'brawl', desc: 'Три щупальца одновременно рвут цель на части; урон агрегированный.' },
      ],
    },
    {
      name: 'Затемнение', level: 7,
      powers: [
        { name: 'Объятия тьмы', level: 3, dice1: 'manipulation', dice2: 'occult', desc: 'Тьма сгущается вокруг жертвы, гасит свет и звук; все проверки восприятия +2 к сложности.' },
        { name: 'Вихрь щупалец', level: 6, dice1: 'wits', dice2: 'occult', desc: 'Из тени вырываются десятки щупалец и опутывают всё в радиусе десяти метров.' },
      ],
    },
    {
      name: 'Сокрытие', level: 7,
      powers: [
        { name: 'Исчезновение', level: 3, dice1: 'wits', dice2: 'stealth', desc: 'Стоит отвести взгляд — он уже не там, где был. Его нельзя сфотографировать.' },
        { name: 'Вуаль леса', level: 6, dice1: 'manipulation', dice2: 'subterfuge', desc: 'Целый лесной участок скрывает его присутствие: даже вампирское чутьё даёт лишь направление.' },
      ],
    },
    {
      name: 'Доминирование', level: 7,
      powers: [
        { name: 'Взгляд без глаз', level: 4, dice1: 'manipulation', dice2: 'intimidation', desc: 'Жертва замирает и не может отвести взгляд от пустого лица; воля тратится на сопротивление.' },
        { name: 'Повеление', level: 7, dice1: 'manipulation', dice2: 'leadership', desc: 'Короткий приказ выполняется немедленно — даже против инстинкта самосохранения.' },
      ],
    },
    {
      name: 'Стремительность', level: 6,
      powers: [
        { name: 'Рывок сквозь лес', level: 3, dice1: 'dexterity', dice2: 'athletics', desc: 'Он оказывается за спиной раньше, чем ветка успевает качнуться.' },
        { name: 'Мгновение', level: 6, dice1: 'dexterity', dice2: 'dodge', desc: 'Дополнительное действие каждый ход без штрафов; его движения не читаются.' },
      ],
    },
    {
      name: 'Стойкость', level: 6,
      powers: [
        { name: 'Неуязвимость', level: 3, dice1: 'stamina', dice2: 'survival', desc: 'Пули и клинки вязнут в нём, как в мокром дереве; урон снижается на 3.' },
        { name: 'Вечность', level: 6, dice1: 'stamina', dice2: 'resolve', desc: 'Он не устаёт, не спит и не стареет; восстановление идёт даже от агрегированных ран.' },
      ],
    },
    {
      name: 'Ясновидение', level: 6,
      powers: [
        { name: 'Чутьё добычи', level: 3, dice1: 'perception', dice2: 'alertness', desc: 'Он чувствует страх и кровь на расстоянии нескольких кварталов.' },
        { name: 'Взгляд из ниоткуда', level: 6, dice1: 'perception', dice2: 'investigation', desc: 'Видит место преступления глазами жертвы и находит любого, кто видел его лицо.' },
      ],
    },
  ],
};
