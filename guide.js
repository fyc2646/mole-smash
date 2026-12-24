// The page behind "How to play": who is who, and what your body has to do. The pictures are the game's own drawings, and they move.
const CARDS = [
  ['plain', 'Mole', 'Hit him fast. The harder you hit, the more he is worth.'],
  ['gold', 'Golden mole', 'Triple points, but he does not stay long.'],
  ['helmet', 'Helmet mole', 'Only a hard hit gets through.'],
  ['twin', 'Twins', 'Hit both at the same time for a big bonus.'],
  ['tough', 'Tough mole', 'He takes five quick punches. Keep going!'],
  ['flyer', 'Flying mole', 'Get under him and jump. The higher, the better.'],
  ['bunny', 'Bunny', 'Do not hit! It costs 500 points and your streak.'],
  ['king', 'Mole King', 'The final fight. Dodge his attack, then hit him while he is dizzy.'],
  ['hammer', 'Hammer', 'Duck! Bend your knees until it has passed.'],
  ['barrel', 'Barrels', 'Jump when they reach you.'],
  ['smash', 'Power smash', 'When the SMASH bar is full, raise both hands and slam them down.'],
  ['row', 'In a row', 'Six hits in a row double your points. Twelve triple them.']];

/** Fills the <dialog>. Returns a function that draws the next picture of every card; it does nothing while the page is closed. */
export function buildGuide(view) {
  const page = document.getElementById('guide'), pens = {};
  document.getElementById('cards').append(...CARDS.map(([name, title, text], i) => { const card = document.createElement('li'), pic = Object.assign(document.createElement('canvas'), { width: 520, height: 340 }); card.className = i < 8 ? name : 'move'; card.append(pic, Object.assign(document.createElement('h3'), { textContent: title }), Object.assign(document.createElement('p'), { textContent: text })); pens[name] = pic.getContext('2d'); return card; }));
  document.getElementById('how').onclick = () => page.showModal(); document.getElementById('got').onclick = () => page.close();
  return () => { if (page.open) for (const name in pens) view.portrait(pens[name], name); };
}
