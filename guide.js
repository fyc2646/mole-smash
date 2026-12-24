// The page behind "How to play", in three steps: how a game goes, what your body does, and who pops up. The pictures are the game's own drawings, and they move.
const PAGES = [
  ['Get started', [
    ['room', '1. Make room', 'Put the laptop on a table. Clear an arm\'s length on every side, and mind the ceiling.', 'third'],
    ['place', '2. Find your spot', 'Step back about two metres (6 feet). The frame turns green when the camera sees you well.', 'third'],
    ['start', '3. Hit the mole to start', 'Every game begins with one punch. After a game, hit him again for the next one.', 'third'],
    ['burst', '3-minute burst', 'Three rounds of 45 seconds, each with something new, and 15 seconds of rest in between. Then you have 30 seconds to beat the Mole King.', 'half'],
    ['endless', 'Endless', 'No rests. Every 30 seconds it gets faster, up to level 10. Step out of the picture for a break, and stay out to finish.', 'half']]],
  ['Your moves', [
    ['punch', 'Punch', 'Swing as if the mole stood in front of you. Faster is worth more; an idle hand does nothing.', 'third move'],
    ['step', 'Step sideways', 'The cat goes where you go. Take a small step towards the moles at the edge.', 'third move'],
    ['hammer', 'Duck', 'A hammer swings at your head. Bend your knees and stay down until it has passed.', 'third move'],
    ['barrel', 'Jump', 'Barrels roll at your feet. Jump when they reach you; a small hop will do.', 'third move'],
    ['smash', 'Power smash', 'Hits fill the SMASH bar. When it is full, raise both hands and slam them down: every mole goes flying.', 'third move'],
    ['row', 'Keep a streak', 'Six hits in a row double your points, twelve triple them. A mole that gets away ends it.', 'third move']]],
  ['The moles', [
    ['plain', 'Mole', 'Hit him before he hides again.'],
    ['gold', 'Golden mole', 'Triple points, but he does not stay long.'],
    ['helmet', 'Helmet mole', 'Only a hard hit gets through.'],
    ['twin', 'Twins', 'Hit both at the same time for a big bonus.'],
    ['tough', 'Tough mole', 'He takes five quick punches. Keep going!'],
    ['flyer', 'Flying mole', 'Get under him and jump. The higher, the better.'],
    ['bunny', 'Bunny', 'Do not hit! It costs 500 points and your streak.'],
    ['king', 'Mole King', 'Ends the 3-minute burst. Dodge his attack, then hit him while he is dizzy.']]]];

/** Fills the <dialog>. Returns a function that draws the next picture of every card on the open page; it does nothing while the guide is closed. */
export function buildGuide(view) {
  const $ = id => document.getElementById(id), make = (tag, props, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; }, box = $('guide'); let pens = [], at = 0;
  const tabs = PAGES.map(([name], i) => make('button', { textContent: name, onclick: () => show(i) })); $('tabs').append(...tabs);
  function show(i) {
    at = i; pens = []; tabs.forEach((t, j) => j === i ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current')); $('next').textContent = i < PAGES.length - 1 ? 'Next' : 'Got it';
    $('cards').replaceChildren(...PAGES[i][1].map(([name, title, text, kind = '']) => { const pic = make('canvas', { width: kind === 'half' ? 830 : kind ? 550 : 520, height: 340 }); pens.push([pic.getContext('2d'), name]); return make('li', { className: `${name} ${kind}` }, pic, make('h3', { textContent: title }), make('p', { textContent: text })); }));
  }
  $('how').onclick = () => { show(0); box.showModal(); }; $('next').onclick = () => at < PAGES.length - 1 ? show(at + 1) : box.close(); $('shut').onclick = () => box.close();
  return () => { if (box.open) for (const [pen, name] of pens) view.portrait(pen, name); };
}
