// Tugmalar dizayni. game.js dan keyin ulanadi.
(function () {
  const icon = body => 'url("data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + body + '</svg>') + '")';
  const white = d => icon('<path fill="#fff" fill-rule="evenodd" d="' + d + '"/>');
  const I = {
    gear: white('M10 2h4l.5 3 1.7.7L18.7 4l2.8 2.8-1.7 2.5.7 1.7 3 .5v1l-3 .5-.7 1.7 1.7 2.5-2.8 2.8-2.5-1.7-1.7.7-.5 3h-4l-.5-3-1.7-.7L5.3 20l-2.8-2.8 1.7-2.5-.7-1.7-3-.5v-1l3-.5.7-1.7-1.7-2.5L5.3 4l2.5 1.7 1.7-.7zM12 8.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7z'),
    eye: white('M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 3.500a3.500 3.500 0 110 7 3.500 3.500 0 010-7z'),
    bag: white('M9 3h6v3a6 6 0 014 6v9H5v-9a6 6 0 014-6zm2 2v1h2V5zM8 13v3h8v-3z'),
    door: white('M5 2h14v20H5zm9 9.500a1.500 1.500 0 100 3 1.500 1.500 0 000-3z'),
    hand: white('M7 11V5h2v6h1V3h2v8h1V4h2v7h1V6h2v10c0 4-3 6-6 6s-5-2-8-9l2-1z'),
    food: white('M5 2h1v7h1V2h2v7h1V2h1v8l-2 2v10H7V12l-2-2zm11 0c3 1 4 5 3 11h-2v9h-2V2z'),
    people: white('M8 4a3.500 3.500 0 110 7 3.500 3.500 0 010-7zm9 1a3 3 0 110 6 3 3 0 010-6zM1 20c0-9 14-9 14 0zm15 0c0-3-1-5-2-6 4-2 9 0 9 6z'),
    floor: white('M12 2l10 5-10 5L2 7zM4 11l8 4 8-4 2 1-10 5-10-5zm0 5l8 4 8-4 2 1-10 5-10-5z'),
    heart: white('M12 21C-5 10 5-1 12 7c7-8 17 3 0 14z'),
    wood: icon('<path fill="#b8692c" d="M3 16L15 4l6 6L9 22z"/><circle cx="6.500" cy="18.500" r="4.200" fill="#f0b56a"/>'),
    stone: icon('<path fill="#b9bec4" d="M3 17l3-10 8-4 7 7v8l-8 4z"/>')
  };

  const css = document.createElement('style');
  css.textContent = `
  .gbtn, #settingsBtn, .hud, .slot {
    color:#fff !important; font-weight:700; font-family:sans-serif; box-sizing:border-box;
    background:linear-gradient(#17681c,#043813) !important;
    border:2px solid #16a31c !important;
    box-shadow:inset 0 1px 0 rgba(255,255,255,.3), 0 2px 4px rgba(0,0,0,.45);
  }
  .gbtn, #settingsBtn { min-height:42px; padding:6px 14px !important; font-size:15px !important;
    border-radius:13px !important; white-space:nowrap; -webkit-user-select:none; user-select:none; }
  .gbtn:active, #settingsBtn:active { filter:brightness(1.4); }
  .gbtn::before, #settingsBtn::before, .stat::before, .hptext::before {
    content:''; display:inline-block; width:20px; height:20px; margin-right:7px;
    vertical-align:-5px; background:center/contain no-repeat; }
  #settingsBtn::before { background-image:${I.gear}; }
  .mode::before { background-image:${I.eye}; }
  .inv::before { background-image:${I.bag}; }
  .interact::before { background-image:${I.door}; }
  .action::before { background-image:${I.hand}; }
  .hud { border-radius:13px !important; padding:6px 10px !important; font-size:13px !important; white-space:nowrap; }
  .stat { margin-right:10px; } .stat:last-child { margin-right:0; }
  .stat::before { width:16px; height:16px; margin-right:4px; vertical-align:-3px; }
  .food::before { background-image:${I.food}; } .wood::before { background-image:${I.wood}; }
  .stone::before { background-image:${I.stone}; } .people::before { background-image:${I.people}; }
  .floor::before { background-image:${I.floor}; }
  .hp { height:26px !important; border-radius:11px !important; border:2px solid #7d0b05 !important; background:#3a0703 !important; }
  .hpfill { background:linear-gradient(#ff2a12,#9c0a00) !important; }
  .hptext { line-height:22px !important; font-size:13px !important; font-weight:700; }
  .hptext::before { width:15px; height:15px; vertical-align:-2px; background-image:${I.heart}; }
  .slot { border-radius:12px !important; }
  .slot[data-item="wood"]::before, .slot[data-item="stone"]::before {
    content:''; width:22px; height:22px; background:center/contain no-repeat; }
  .slot[data-item="wood"]::before { background-image:${I.wood}; }
  .slot[data-item="stone"]::before { background-image:${I.stone}; }
  #joyBase { background:rgba(20,230,40,.4) !important; border:3px solid rgba(255,255,255,.75) !important; }
  #joyKnob { background:rgba(230,255,230,.85) !important; }
  .menu { z-index:20; box-sizing:border-box; width:max-content; max-width:92vw; max-height:calc(100% - 12px) !important; }
  .menu > button:last-child { position:sticky; bottom:0; background:#c62828; color:#fff; border:0; border-radius:8px; font-weight:700; }
  `;
  document.head.appendChild(css);

  [craftMenu, npcMenu, settingsPanel, invPanel].forEach(m => m.classList.add('menu'));

  const set = document.getElementById('settingsBtn');
  [[modeBtn, 'mode'], [invBtn, 'inv'], [interactBtn, 'interact'], [actionBtn, 'action']]
    .forEach(([el, name]) => el.classList.add('gbtn', name));
  hud.classList.add('hud');
  hotSlots.forEach(s => s.classList.add('slot'));
  hpBar.classList.add('hp'); hpFill.classList.add('hpfill'); hpText.classList.add('hptext');
  hpBar.style.top = '52px';

  // Joylashuv: menyular tepada o'ngda, harakat tugmalari bosh barmoq ostida.
  // Sozlamada o'zingiz surgan tugmalarga tegilmaydi.
  const place = (el, key, pos) => { if (!layout[key]) Object.assign(el.style, pos); };
  place(set, 'settings', { top: '8px', right: '12px' });
  place(modeBtn, 'mode', { top: '54px', right: '12px' });
  place(invBtn, 'inv', { top: '100px', right: '12px' });
  place(actionBtn, 'action', { bottom: '10px', right: '14px', left: 'auto', transform: 'none', minHeight: '52px' });
  place(interactBtn, 'interact', { bottom: '68px', right: '14px' });
})();
